import { SqliteStore } from "./Store";

type Ranking = {
  id?: string;
  word?: string;
  count: number;
};

interface MinecraftWorld {
  name: string;
  value: string;
}

/**
 * Build the regex to extract the banned words from a text.
 * @param words The banned words.
 */
function buildBannedRegex(words: string[]): RegExp {
  const escaped = words.map((word) =>
    word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  );
  const regex = escaped.length
    ? `(?:[".(_*-]|\\b|^)(${escaped.join("|")})(?:[".)_*-]|\\b|$)`
    : "a^";
  return new RegExp(regex, "g");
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
    const { changes } = this.store.db
      .prepare("INSERT OR IGNORE INTO banned_word (guild_id, word) VALUES (?, ?)")
      .run(this.guildId, word);
    return changes > 0 ? word : undefined;
  }

  wordList() {
    return this.wordRanking();
  }

  remove(word: string) {
    const { changes } = this.store.db
      .prepare("DELETE FROM banned_word WHERE guild_id = ? AND word = ?")
      .run(this.guildId, word);
    return changes > 0 ? word : undefined;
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
 * The Minecraft worlds a guild can start the server with.
 */
class WorldList {
  constructor(private store: SqliteStore, private guildId: string) {}

  add(name: string, folderName: string): string | undefined {
    const { changes } = this.store.db
      .prepare(
        "INSERT OR IGNORE INTO world (guild_id, name, folder) VALUES (?, ?, ?)"
      )
      .run(this.guildId, name, folderName);
    return changes > 0 ? name : undefined;
  }

  get(folderName?: string | null): MinecraftWorld | undefined {
    if (!folderName) return undefined;

    const row = this.store.db
      .prepare("SELECT name, folder FROM world WHERE guild_id = ? AND folder = ?")
      .get(this.guildId, folderName);
    return row
      ? { name: row.name as string, value: row.folder as string }
      : undefined;
  }

  get worldList(): MinecraftWorld[] {
    return this.store.db
      .prepare(
        "SELECT name, folder FROM world WHERE guild_id = ? ORDER BY rowid"
      )
      .all(this.guildId)
      .map((row) => ({ name: row.name as string, value: row.folder as string }));
  }

  remove(name: string): string | undefined {
    const world = this.get(name);
    if (!world) return undefined;

    this.store.db
      .prepare("DELETE FROM world WHERE guild_id = ? AND folder = ?")
      .run(this.guildId, name);
    return world.name;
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

  get(): string | undefined {
    const row = this.store.db
      .prepare(
        "SELECT sentence FROM warning_sentence WHERE guild_id = ? ORDER BY RANDOM() LIMIT 1"
      )
      .get(this.guildId);
    return row?.sentence as string | undefined;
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
  WorldList,
  SentenceList,
  Ranking,
  MinecraftWorld,
  buildBannedRegex,
};
