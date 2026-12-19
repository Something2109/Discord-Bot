import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * The sqlite file shared by all the guilds.
 * Every guild owns its rows by the guild id, and removing a guild
 * removes all of them.
 */
class SqliteStore {
  readonly db: DatabaseSync;

  constructor(file: string) {
    fs.mkdirSync(path.dirname(file), { recursive: true });

    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS guild (id TEXT PRIMARY KEY);

      CREATE TABLE IF NOT EXISTS banned_word (
        guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
        word TEXT NOT NULL,
        PRIMARY KEY (guild_id, word)
      );

      CREATE TABLE IF NOT EXISTS word_count (
        guild_id TEXT NOT NULL,
        word TEXT NOT NULL,
        user_id TEXT NOT NULL,
        count INTEGER NOT NULL,
        PRIMARY KEY (guild_id, word, user_id),
        FOREIGN KEY (guild_id, word)
          REFERENCES banned_word(guild_id, word) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS warning_sentence (
        guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
        sentence TEXT NOT NULL,
        PRIMARY KEY (guild_id, sentence)
      );

      CREATE TABLE IF NOT EXISTS world (
        guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        folder TEXT NOT NULL,
        PRIMARY KEY (guild_id, folder)
      );
    `);
  }

  get guildIds(): string[] {
    return this.db
      .prepare("SELECT id FROM guild")
      .all()
      .map((row) => row.id as string);
  }

  /**
   * @returns true if the guild was added, false if it already existed.
   */
  addGuild(guildId: string): boolean {
    const { changes } = this.db
      .prepare("INSERT OR IGNORE INTO guild (id) VALUES (?)")
      .run(guildId);
    return changes > 0;
  }

  /**
   * @returns true if the guild was removed, false if it did not exist.
   */
  removeGuild(guildId: string): boolean {
    const { changes } = this.db
      .prepare("DELETE FROM guild WHERE id = ?")
      .run(guildId);
    return changes > 0;
  }
}

export { SqliteStore };
