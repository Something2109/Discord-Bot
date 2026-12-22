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

/**
 * The sentences the bot answers with when a banned word is said.
 */
class SentenceList {
  constructor(private store: SqliteStore, private guildId: string) {}

  add(sentence: string) {
    const { changes } = this.store.db
      .prepare(
        "INSERT OR IGNORE INTO warning_sentence (guild_id, sentence) VALUES (?, ?)"
      )
      .run(this.guildId, sentence);
    return changes > 0 ? sentence : undefined;
  }

  /** Every sentence, in the order they were added, with its bound words. */
  all(): { sentence: string; words: string[] }[] {
    const bindings = this.store.db
      .prepare(
        "SELECT word, sentence FROM reply_binding WHERE guild_id = ? ORDER BY word"
      )
      .all(this.guildId);
    return this.store.db
      .prepare(
        "SELECT sentence FROM warning_sentence WHERE guild_id = ? ORDER BY rowid"
      )
      .all(this.guildId)
      .map(({ sentence }) => ({
        sentence: sentence as string,
        words: bindings
          .filter((binding) => binding.sentence === sentence)
          .map((binding) => binding.word as string),
      }));
  }

  /**
   * A random sentence bound to one of the said words,
   * or else one bound to no word.
   */
  get(said: string[] = []): string | undefined {
    const all = this.all();
    const own = all.filter(({ words }) => words.some((w) => said.includes(w)));
    const pool = own.length > 0 ? own : all.filter(({ words }) => words.length === 0);
    return pool[Math.floor(Math.random() * pool.length)]?.sentence;
  }

  /**
   * Bind every sentence to every word, both already in the lists.
   * @returns The number of new bindings.
   */
  bind(words: string[], sentences: string[]): number {
    const insert = this.store.db.prepare(
      "INSERT OR IGNORE INTO reply_binding (guild_id, word, sentence) VALUES (?, ?, ?)"
    );
    let added = 0;
    for (const word of words) {
      for (const sentence of sentences) {
        added += Number(insert.run(this.guildId, word, sentence).changes);
      }
    }
    return added;
  }

  /**
   * Unbind the sentences from the words, every sentence if none is given.
   * @returns The number of bindings removed.
   */
  unbind(words: string[], sentences?: string[]): number {
    const targets = sentences ?? this.all().map(({ sentence }) => sentence);
    const remove = this.store.db.prepare(
      "DELETE FROM reply_binding WHERE guild_id = ? AND word = ? AND sentence = ?"
    );
    let removed = 0;
    for (const word of words) {
      for (const sentence of targets) {
        removed += Number(remove.run(this.guildId, word, sentence).changes);
      }
    }
    return removed;
  }

  /**
   * Change a sentence, keeping its number and bindings.
   * @returns False if it is gone, or the new text is another sentence.
   */
  edit(sentence: string, next: string): boolean {
    const { changes } = this.store.db
      .prepare(
        "UPDATE OR IGNORE warning_sentence SET sentence = ? WHERE guild_id = ? AND sentence = ?"
      )
      .run(next, this.guildId, sentence);
    return changes > 0;
  }

  remove(sentence: string) {
    const { changes } = this.store.db
      .prepare(
        "DELETE FROM warning_sentence WHERE guild_id = ? AND sentence = ?"
      )
      .run(this.guildId, sentence);
    return changes > 0 ? sentence : undefined;
  }
}

export {
  WordList,
  SentenceList,
  Ranking,
  buildBannedRegex,
};
