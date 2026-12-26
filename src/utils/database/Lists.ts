import type { Period, Ranking, ReplyInfo, TrackedWord, WordOptions } from "../web/types";
import { findWords, wordKey } from "../words/findWords";
import { dayKey, periodStart } from "../words/period";
import { SqliteStore } from "./Store";

/** The tables keyed by a word, which follow it when it is renamed. */
const WORD_TABLES = ["word_count", "word_day", "reply_binding", "word_mention", "word_cooldown", "reply_chance"];

/**
 * The banned words of a guild and how many times each user said them.
 */
class WordList {
  constructor(private store: SqliteStore, private guildId: string) {}

  /** The banned words said in a message, one for each time. */
  said(text: string): string[] {
    return findWords(this.wordList(), text);
  }

  /** @returns The word as it is saved, or undefined if it is not tracked. */
  find(word: string): string | undefined {
    const words = this.wordList().map((item) => item.word);
    // The words of older versions may be saved in upper case or another Unicode form
    return words.find((saved) => saved === word) ?? words.find((saved) => wordKey(saved) === wordKey(word));
  }

  /** @returns The word, or undefined if it is blank or already tracked. */
  add(word: string, { anywhere = false, disguised = false, lookalike = false }: Partial<WordOptions> = {}) {
    if (!word.trim() || this.find(word) !== undefined) return undefined;
    this.store.db
      .prepare("INSERT INTO banned_word (guild_id, word, anywhere, disguised, lookalike) VALUES (?, ?, ?, ?, ?)")
      .run(this.guildId, wordKey(word), Number(anywhere), Number(disguised), Number(lookalike));
    return word;
  }

  /** The tracked words, the most said first. */
  wordList(): TrackedWord[] {
    return this.store.db
      .prepare(
        `SELECT b.word, b.anywhere, b.disguised, b.lookalike, COALESCE(SUM(c.count), 0) AS count
         FROM banned_word b
         LEFT JOIN word_count c
           ON c.guild_id = b.guild_id AND c.word = b.word
         WHERE b.guild_id = ? GROUP BY b.word ORDER BY count DESC`
      )
      .all(this.guildId)
      .map((row) => ({
        word: row.word as string,
        count: row.count as number,
        anywhere: row.anywhere === 1,
        disguised: row.disguised === 1,
        lookalike: row.lookalike === 1,
      }));
  }

  remove(word: string) {
    const saved = this.find(word);
    if (saved === undefined) return undefined;
    // The cooldowns and chances have no key to the word, the empty one meaning any word
    for (const table of ["word_cooldown", "reply_chance", "banned_word"]) {
      this.store.db.prepare(`DELETE FROM ${table} WHERE guild_id = ? AND word = ?`).run(this.guildId, saved);
    }
    return word;
  }

  /**
   * Change a word or how it is matched, keeping its counts, its replies
   * and the options not given.
   * @returns False if the word is not tracked, or the new one is blank or already is.
   */
  edit(word: string, changes: Partial<WordOptions & { word: string }>): boolean {
    const from = this.find(word);
    const current = this.wordList().find((item) => item.word === from);
    if (!current || changes.word?.trim() === "") return false;

    const { word: next, ...options } = changes;
    const {
      anywhere = current.anywhere,
      disguised = current.disguised,
      lookalike = current.lookalike,
    } = options;
    if (next === undefined || wordKey(next) === wordKey(current.word)) {
      this.store.db
        .prepare("UPDATE banned_word SET anywhere = ?, disguised = ?, lookalike = ? WHERE guild_id = ? AND word = ?")
        .run(Number(anywhere), Number(disguised), Number(lookalike), this.guildId, current.word);
      return true;
    }
    if (this.find(next) !== undefined) return false;

    // The counts follow the word: add it, move them, remove the old one
    this.transaction(() => {
      this.add(next, { anywhere, disguised, lookalike });
      for (const table of WORD_TABLES) {
        this.store.db
          .prepare(`UPDATE ${table} SET word = ? WHERE guild_id = ? AND word = ?`)
          .run(wordKey(next), this.guildId, current.word);
      }
      this.remove(current.word);
    });
    return true;
  }

  private transaction(work: () => void) {
    this.store.db.exec("BEGIN");
    try {
      work();
      this.store.db.exec("COMMIT");
    } catch (error) {
      this.store.db.exec("ROLLBACK");
      throw error;
    }
  }

  /**
   * Count the words a user said in a message, as given by said,
   * in the total and in the day.
   */
  count(said: string[], userId: string, now = new Date()) {
    const total = this.store.db.prepare(
      `INSERT INTO word_count (guild_id, word, user_id, count)
       SELECT guild_id, word, ?, ? FROM banned_word
       WHERE guild_id = ? AND word = ?
       ON CONFLICT (guild_id, word, user_id) DO UPDATE SET count = count + excluded.count`
    );
    const daily = this.store.db.prepare(
      `INSERT INTO word_day (guild_id, word, user_id, day, count)
       SELECT guild_id, word, ?, ?, ? FROM banned_word
       WHERE guild_id = ? AND word = ?
       ON CONFLICT (guild_id, word, user_id, day) DO UPDATE SET count = count + excluded.count`
    );
    this.transaction(() => {
      // One write for each word: a message can repeat a short one thousands of times
      for (const word of new Set(said)) {
        const times = said.filter((item) => item === word).length;
        total.run(userId, times, this.guildId, word);
        daily.run(userId, dayKey(now), times, this.guildId, word);
      }
    });
  }

  /** The words of a user, or the users of a word, or of all the words if neither is given. */
  ranking(word?: string, userId?: string, period: Period = "all", now = new Date()): Ranking[] {
    const wanted: [string, string | undefined][] = [
      ["guild_id = ?", this.guildId],
      ["user_id = ?", userId],
      ["word = ?", userId || !word ? undefined : this.find(word) ?? word],
      ["day >= ?", period === "all" ? undefined : periodStart(period, now)],
    ];
    const used = wanted.filter((item): item is [string, string] => Boolean(item[1]));
    const column = userId ? "word" : "user_id";
    return this.store.db
      .prepare(
        `SELECT ${column} AS name, SUM(count) AS total FROM ${period === "all" ? "word_count" : "word_day"}
         WHERE ${used.map(([condition]) => condition).join(" AND ")}
         GROUP BY ${column} ORDER BY total DESC, name`
      )
      .all(...used.map(([, value]) => value))
      .map((row) => ({ [userId ? "word" : "id"]: row.name as string, count: row.total as number }));
  }

  /** Who said the words the most, from a day up to another one not included. */
  rankingBetween(from: string, to: string): { id: string; count: number }[] {
    return this.store.db
      .prepare(
        `SELECT user_id AS id, SUM(count) AS total FROM word_day
         WHERE guild_id = ? AND day >= ? AND day < ?
         GROUP BY user_id ORDER BY total DESC, user_id`
      )
      .all(this.guildId, from, to)
      .map((row) => ({ id: row.id as string, count: row.total as number }));
  }
}

/** What the bot answers with: a sentence, an image or both. */
type ReplyContent = Pick<ReplyInfo, "sentence" | "image">;

/**
 * The replies the bot answers with when a banned word is said.
 */
class SentenceList {
  constructor(private store: SqliteStore, private guildId: string) {}

  /** @returns False if the same reply is already there. */
  add(sentence: string, image = ""): boolean {
    const { changes } = this.store.db
      .prepare("INSERT OR IGNORE INTO reply (guild_id, sentence, image) VALUES (?, ?, ?)")
      .run(this.guildId, sentence, image);
    return changes > 0;
  }

  /** Every reply, in the order they were added, with its bound words. */
  all(): ReplyInfo[] {
    const bindings = this.store.db
      .prepare("SELECT word, reply_id FROM reply_binding WHERE guild_id = ? ORDER BY word")
      .all(this.guildId);
    return this.store.db
      .prepare("SELECT id, sentence, image FROM reply WHERE guild_id = ? ORDER BY id")
      .all(this.guildId)
      .map((row) => ({
        id: row.id as number,
        sentence: row.sentence as string,
        image: row.image as string,
        words: bindings
          .filter((binding) => binding.reply_id === row.id)
          .map((binding) => binding.word as string),
      }));
  }

  /**
   * The replies bound to one of the said words,
   * or else the ones bound to no word, unless general is false.
   */
  candidates(said: string[] = [], general = true): ReplyInfo[] {
    const all = this.all();
    const own = all.filter(({ words }) => words.some((w) => said.includes(w)));
    return own.length > 0 || !general ? own : all.filter(({ words }) => words.length === 0);
  }

  /** A random reply of the candidates. */
  get(said: string[] = [], general = true): ReplyContent | undefined {
    const pool = this.candidates(said, general);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /**
   * Bind every reply to every word, both already in the lists.
   * @returns The number of new bindings.
   */
  bind(words: string[], ids: number[]): number {
    const insert = this.store.db.prepare(
      "INSERT OR IGNORE INTO reply_binding (guild_id, word, reply_id) VALUES (?, ?, ?)"
    );
    let added = 0;
    for (const word of words) {
      for (const id of ids) added += Number(insert.run(this.guildId, word, id).changes);
    }
    return added;
  }

  /**
   * Unbind the replies from the words, every reply if none is given.
   * @returns The number of bindings removed.
   */
  unbind(words: string[], ids?: number[]): number {
    const targets = ids ?? this.all().map(({ id }) => id);
    const remove = this.store.db.prepare(
      "DELETE FROM reply_binding WHERE guild_id = ? AND word = ? AND reply_id = ?"
    );
    let removed = 0;
    for (const word of words) {
      for (const id of targets) removed += Number(remove.run(this.guildId, word, id).changes);
    }
    return removed;
  }

  /**
   * Change a reply, keeping its number and bindings.
   * @returns False if it is gone, or it becomes the same as another one.
   */
  edit(id: number, { sentence, image }: ReplyContent): boolean {
    const { changes } = this.store.db
      .prepare("UPDATE OR IGNORE reply SET sentence = ?, image = ? WHERE guild_id = ? AND id = ?")
      .run(sentence, image, this.guildId, id);
    return changes > 0;
  }

  /** @returns False if there is no such reply. */
  remove(id: number): boolean {
    const { changes } = this.store.db
      .prepare("DELETE FROM reply WHERE guild_id = ? AND id = ?")
      .run(this.guildId, id);
    return changes > 0;
  }
}

export {
  WordList,
  SentenceList,
  Ranking,
};
