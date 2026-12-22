import { SqliteStore } from "./Store";

type Ranking = {
  id?: string;
  word?: string;
  count: number;
};

/**
 * Build the regex to extract the banned words from a text.
 * @param words The banned words.
 */
function buildBannedRegex(words: string[]): RegExp {
  const escaped = words.map((word) =>
    word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  );
  // Not inside a longer word, in any language: \b only knows ASCII letters
  const regex = escaped.length
    ? `(?<![\\p{L}\\p{N}])(${escaped.join("|")})(?![\\p{L}\\p{N}])`
    : "a^";
  return new RegExp(regex, "giu");
}

/**
 * The banned words of a guild and how many times each user said them.
 */
class WordList {
  constructor(private store: SqliteStore, private guildId: string) {}

  get bannedWords(): RegExp {
    const rows = this.store.db
      .prepare("SELECT word FROM banned_word WHERE guild_id = ?")
      .all(this.guildId);
    return buildBannedRegex(rows.map((row) => row.word as string));
  }

  add(word: string) {
    // The messages are matched in lower case
    const { changes } = this.store.db
      .prepare("INSERT OR IGNORE INTO banned_word (guild_id, word) VALUES (?, ?)")
      .run(this.guildId, word.toLowerCase());
    return changes > 0 ? word : undefined;
  }

  wordList() {
    return this.wordRanking();
  }

  remove(word: string) {
    const { changes } = this.store.db
      .prepare("DELETE FROM banned_word WHERE guild_id = ? AND word IN (?, ?)")
      .run(this.guildId, word, word.toLowerCase());
    return changes > 0 ? word : undefined;
  }

  /**
   * @returns False if the word is not tracked or the new one already is.
   */
  rename(word: string, next: string): boolean {
    const from = word.toLowerCase();
    const to = next.toLowerCase();
    const has = this.store.db.prepare(
      "SELECT 1 FROM banned_word WHERE guild_id = ? AND word = ?"
    );
    if (!to || !has.get(this.guildId, from) || has.get(this.guildId, to)) return false;

    // The counts follow the word: add it, move them, remove the old one
    this.store.db.exec("BEGIN");
    try {
      this.add(to);
      for (const table of ["word_count", "reply_binding"]) {
        this.store.db
          .prepare(`UPDATE ${table} SET word = ? WHERE guild_id = ? AND word = ?`)
          .run(to, this.guildId, from);
      }
      this.remove(from);
      this.store.db.exec("COMMIT");
    } catch (error) {
      this.store.db.exec("ROLLBACK");
      throw error;
    }
    return true;
  }

  count(word: string, userId: string) {
    this.store.db
      .prepare(
        `INSERT INTO word_count (guild_id, word, user_id, count)
         SELECT guild_id, word, ?, 1 FROM banned_word
         WHERE guild_id = ? AND word = ?
         ON CONFLICT (guild_id, word, user_id) DO UPDATE SET count = count + 1`
      )
      .run(userId, this.guildId, word);
  }

  ranking(word?: string, userId?: string): Ranking[] {
    if (userId) return this.wordRanking(userId);
    return this.userRanking(word);
  }

  /**
   * The word ranking of a user, or the global one if no user given.
   */
  private wordRanking(userId?: string): Ranking[] {
    const rows = userId
      ? this.store.db
          .prepare(
            `SELECT word, count FROM word_count
             WHERE guild_id = ? AND user_id = ? ORDER BY count DESC`
          )
          .all(this.guildId, userId)
      : this.store.db
          .prepare(
            `SELECT b.word AS word, COALESCE(SUM(c.count), 0) AS count
             FROM banned_word b
             LEFT JOIN word_count c
               ON c.guild_id = b.guild_id AND c.word = b.word
             WHERE b.guild_id = ? GROUP BY b.word ORDER BY count DESC`
          )
          .all(this.guildId);

    return rows.map((row) => ({
      word: row.word as string,
      count: row.count as number,
    }));
  }

  /**
   * The user ranking of a word, or of all the words if no word given.
   */
  private userRanking(word?: string): Ranking[] {
    const rows = word
      ? this.store.db
          .prepare(
            `SELECT user_id AS id, count FROM word_count
             WHERE guild_id = ? AND word = ? ORDER BY count DESC`
          )
          .all(this.guildId, word)
      : this.store.db
          .prepare(
            `SELECT user_id AS id, SUM(count) AS count FROM word_count
             WHERE guild_id = ? GROUP BY user_id ORDER BY count DESC`
          )
          .all(this.guildId);

    return rows.map((row) => ({
      id: row.id as string,
      count: row.count as number,
    }));
  }
}

/** What the bot answers with: a sentence, an image or both. */
interface ReplyContent {
  sentence: string;
  /** The name of the image, "" without one. */
  image: string;
}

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
  all(): (ReplyContent & { id: number; words: string[] })[] {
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
   * A random reply bound to one of the said words,
   * or else one bound to no word.
   */
  get(said: string[] = []): ReplyContent | undefined {
    const all = this.all();
    const own = all.filter(({ words }) => words.some((w) => said.includes(w)));
    const pool = own.length > 0 ? own : all.filter(({ words }) => words.length === 0);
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
  buildBannedRegex,
};
