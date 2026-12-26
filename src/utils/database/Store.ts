import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/** The user_version after the last step of migrate, raised with each new step. */
const VERSION = 20;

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

      -- The information of a world folder, shared by the guilds
      CREATE TABLE IF NOT EXISTS world_info (
        folder TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT ''
      );

      -- The guilds allowed to start each world
      CREATE TABLE IF NOT EXISTS world_access (
        guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
        folder TEXT NOT NULL
          REFERENCES world_info(folder) ON DELETE CASCADE ON UPDATE CASCADE,
        PRIMARY KEY (guild_id, folder)
      );

      -- What each guild turns off or limits to roles, by command code
      CREATE TABLE IF NOT EXISTS command_rule (
        guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
        code TEXT NOT NULL,
        enabled INTEGER,
        roles TEXT,
        PRIMARY KEY (guild_id, code)
      );

      -- The settings changed by "config set", over the .env values
      CREATE TABLE IF NOT EXISTS setting (
        name TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
    this.migrate();
  }

  /**
   * Update the tables made by an older version of the bot,
   * using the user_version of the file to know which changes are done.
   */
  private migrate() {
    const { user_version } = this.db.prepare("PRAGMA user_version").get() as {
      user_version: number;
    };

    if (user_version < 1) {
      // Version 1: the "world" table, with a name per guild, is split into
      // world_info, one name per folder, and world_access.
      const hasOldTable = this.db
        .prepare(
          "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'world'"
        )
        .get();

      this.db.exec("BEGIN");
      try {
        if (hasOldTable) {
          this.db.exec(`
            INSERT OR IGNORE INTO world_info (folder, name)
              SELECT folder, MIN(name) FROM world GROUP BY folder;
            INSERT OR IGNORE INTO world_access (guild_id, folder)
              SELECT guild_id, folder FROM world;
            DROP TABLE world;
          `);
        }
        this.db.exec("PRAGMA user_version = 1; COMMIT;");
      } catch (error) {
        this.db.exec("ROLLBACK");
        throw error;
      }
    }

    if (user_version < 2) {
      // Version 2: a sentence may be for one banned word, '' is for any
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS warning_sentence (
          guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
          sentence TEXT NOT NULL,
          PRIMARY KEY (guild_id, sentence)
        );
        ALTER TABLE warning_sentence ADD COLUMN word TEXT NOT NULL DEFAULT '';
        PRAGMA user_version = 2;
        COMMIT;
      `);
    }

    if (user_version < 3) {
      // Version 3: a sentence can be bound to many words, not only one
      this.db.exec(`
        BEGIN;
        CREATE TABLE reply_binding (
          guild_id TEXT NOT NULL,
          word TEXT NOT NULL,
          sentence TEXT NOT NULL,
          PRIMARY KEY (guild_id, word, sentence),
          FOREIGN KEY (guild_id, word)
            REFERENCES banned_word(guild_id, word) ON DELETE CASCADE,
          FOREIGN KEY (guild_id, sentence)
            REFERENCES warning_sentence(guild_id, sentence)
            ON DELETE CASCADE ON UPDATE CASCADE
        );
        INSERT INTO reply_binding (guild_id, word, sentence)
          SELECT s.guild_id, s.word, s.sentence FROM warning_sentence s
          JOIN banned_word b ON b.guild_id = s.guild_id AND b.word = s.word;
        ALTER TABLE warning_sentence DROP COLUMN word;
        PRAGMA user_version = 3;
        COMMIT;
      `);
    }

    if (user_version < 4) {
      // Version 4: a reply may be an image, so it is known by an id
      this.db.exec(`
        BEGIN;
        CREATE TABLE reply (
          id INTEGER PRIMARY KEY,
          guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
          sentence TEXT NOT NULL,
          image TEXT NOT NULL DEFAULT '',
          UNIQUE (guild_id, sentence, image)
        );
        INSERT INTO reply (guild_id, sentence)
          SELECT guild_id, sentence FROM warning_sentence ORDER BY rowid;
        CREATE TABLE binding (
          guild_id TEXT NOT NULL,
          word TEXT NOT NULL,
          reply_id INTEGER NOT NULL REFERENCES reply(id) ON DELETE CASCADE,
          PRIMARY KEY (guild_id, word, reply_id),
          FOREIGN KEY (guild_id, word)
            REFERENCES banned_word(guild_id, word) ON DELETE CASCADE
        );
        INSERT INTO binding (guild_id, word, reply_id)
          SELECT b.guild_id, b.word, r.id FROM reply_binding b
          JOIN reply r ON r.guild_id = b.guild_id AND r.sentence = b.sentence;
        DROP TABLE reply_binding;
        DROP TABLE warning_sentence;
        ALTER TABLE binding RENAME TO reply_binding;
        PRAGMA user_version = 4;
        COMMIT;
      `);
    }

    if (user_version < 5) {
      // Version 5: a word may also match inside others, or stretched and split
      this.db.exec(`
        BEGIN;
        ALTER TABLE banned_word ADD COLUMN anywhere INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE banned_word ADD COLUMN disguised INTEGER NOT NULL DEFAULT 0;
        PRAGMA user_version = 5;
        COMMIT;
      `);
    }

    if (user_version < 6) {
      // Version 6: the playlists saved by each guild
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS playlist (
          id INTEGER PRIMARY KEY,
          guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          UNIQUE (guild_id, name)
        );
        CREATE TABLE IF NOT EXISTS playlist_song (
          playlist_id INTEGER NOT NULL REFERENCES playlist(id) ON DELETE CASCADE,
          position INTEGER NOT NULL,
          url TEXT NOT NULL,
          title TEXT NOT NULL,
          length INTEGER,
          PRIMARY KEY (playlist_id, position)
        );
        PRAGMA user_version = 6;
        COMMIT;
      `);
    }

    if (user_version < 7) {
      // Version 7: the channel each guild shares with the chat of the game
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS chat_link (
          guild_id TEXT PRIMARY KEY REFERENCES guild(id) ON DELETE CASCADE,
          channel_id TEXT NOT NULL
        );
        PRAGMA user_version = 7;
        COMMIT;
      `);
    }

    if (user_version < 8) {
      // Version 8: the counts of each day, for the ranking of a week or a month,
      // and which messages are counted
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS word_day (
          guild_id TEXT NOT NULL,
          word TEXT NOT NULL,
          user_id TEXT NOT NULL,
          day TEXT NOT NULL,
          count INTEGER NOT NULL,
          PRIMARY KEY (guild_id, word, user_id, day),
          FOREIGN KEY (guild_id, word)
            REFERENCES banned_word(guild_id, word) ON DELETE CASCADE
        );
        -- The web panel reads the periods every few seconds
        CREATE INDEX IF NOT EXISTS word_day_ranking ON word_day (guild_id, day, user_id, count);
        CREATE TABLE IF NOT EXISTS word_rule (
          guild_id TEXT PRIMARY KEY REFERENCES guild(id) ON DELETE CASCADE,
          cooldown INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS word_exempt (
          guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
          kind TEXT NOT NULL,
          target_id TEXT NOT NULL,
          PRIMARY KEY (guild_id, kind, target_id)
        );
        PRAGMA user_version = 8;
        COMMIT;
      `);
    }

    if (user_version < 9) {
      // Version 9: the users tagged instead of the author when a word is said
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS word_mention (
          guild_id TEXT NOT NULL,
          word TEXT NOT NULL,
          user_id TEXT NOT NULL,
          PRIMARY KEY (guild_id, word, user_id),
          FOREIGN KEY (guild_id, word)
            REFERENCES banned_word(guild_id, word) ON DELETE CASCADE
        );
        PRAGMA user_version = 9;
        COMMIT;
      `);
    }

    if (user_version < 10) {
      // Version 10: the words also found without accents, or with digits for letters
      this.db.exec(`
        BEGIN;
        ALTER TABLE banned_word ADD COLUMN lookalike INTEGER NOT NULL DEFAULT 0;
        PRAGMA user_version = 10;
        COMMIT;
      `);
    }

    if (user_version < 11) {
      // Version 11: the cooldown of a word, a user or both, over the one of the guild.
      // An empty word or user stands for any, so the key has no null in it.
      // The cooldown command became a group: its rules go to the whole group.
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS word_cooldown (
          guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
          word TEXT NOT NULL,
          user_id TEXT NOT NULL,
          seconds INTEGER NOT NULL,
          PRIMARY KEY (guild_id, word, user_id)
        );
        UPDATE command_rule SET code = 'word-ranking.cooldown.*' WHERE code = 'word-ranking.cooldown';
        PRAGMA user_version = 11;
        COMMIT;
      `);
    }

    if (user_version < 12) {
      // Version 12: the words answered only some of the times they are said
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS word_reply_chance (
          guild_id TEXT NOT NULL,
          word TEXT NOT NULL,
          percent INTEGER NOT NULL,
          PRIMARY KEY (guild_id, word),
          FOREIGN KEY (guild_id, word)
            REFERENCES banned_word(guild_id, word) ON DELETE CASCADE
        );
        PRAGMA user_version = 12;
        COMMIT;
      `);
    }

    if (user_version < 13) {
      // Version 13: the chance of a reply for the guild, a word, a user or both, like the cooldowns.
      // An empty word and user is the guild. The chance command moved to its own group.
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS reply_chance (
          guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
          word TEXT NOT NULL,
          user_id TEXT NOT NULL,
          percent INTEGER NOT NULL,
          PRIMARY KEY (guild_id, word, user_id)
        );
        INSERT OR IGNORE INTO reply_chance (guild_id, word, user_id, percent)
          SELECT guild_id, word, '', percent FROM word_reply_chance;
        DROP TABLE word_reply_chance;
        UPDATE command_rule SET code = 'word-ranking.chance.*' WHERE code = 'word-ranking.reply.chance';
        PRAGMA user_version = 13;
        COMMIT;
      `);
    }

    if (user_version < 14) {
      // Version 14: the world last run by the bot ('') and by each guild.
      // No reference to guild, so a guild the bot left finds its world again when it comes back.
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS last_world (
          guild_id TEXT PRIMARY KEY,
          world TEXT NOT NULL
        );
        PRAGMA user_version = 14;
        COMMIT;
      `);
    }

    if (user_version < 15) {
      // Version 15: when each player was in a world of a guild, in milliseconds.
      // No reference to guild, like the last world.
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS play_session (
          id INTEGER PRIMARY KEY,
          guild_id TEXT NOT NULL,
          folder TEXT NOT NULL,
          player TEXT NOT NULL,
          start_time INTEGER NOT NULL,
          end_time INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS play_session_guild ON play_session (guild_id);
        PRAGMA user_version = 15;
        COMMIT;
      `);
    }

    if (user_version < 16) {
      // Version 16: the music of each guild, its songs as JSON as they are only read all at once
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS saved_queue (
          guild_id TEXT PRIMARY KEY REFERENCES guild(id) ON DELETE CASCADE,
          state TEXT NOT NULL,
          position INTEGER NOT NULL
        );
        PRAGMA user_version = 16;
        COMMIT;
      `);
    }

    if (user_version < 17) {
      // Version 17: the cover of a song, when its link does not tell it
      this.db.exec(`
        BEGIN;
        ALTER TABLE playlist_song ADD COLUMN picture TEXT;
        PRAGMA user_version = 17;
        COMMIT;
      `);
    }

    if (user_version < 18) {
      // Version 18: the channel each guild gets its weekly summary in,
      // and the Monday of the last one, so a restart never sends it twice
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS weekly_summary (
          guild_id TEXT PRIMARY KEY REFERENCES guild(id) ON DELETE CASCADE,
          channel_id TEXT NOT NULL,
          week TEXT NOT NULL
        );
        PRAGMA user_version = 18;
        COMMIT;
      `);
    }

    if (user_version < 19) {
      // Version 19: when each player died in a world of a guild, kept like the play sessions
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS player_death (
          id INTEGER PRIMARY KEY,
          guild_id TEXT NOT NULL,
          folder TEXT NOT NULL,
          player TEXT NOT NULL,
          time INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS player_death_guild ON player_death (guild_id, time);
        PRAGMA user_version = 19;
        COMMIT;
      `);
    }

    if (user_version < 20) {
      // Version 20: the songs played in each guild, and who asked for them
      this.db.exec(`
        BEGIN;
        CREATE TABLE IF NOT EXISTS song_play (
          id INTEGER PRIMARY KEY,
          guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
          url TEXT NOT NULL,
          title TEXT NOT NULL,
          length INTEGER,
          user_id TEXT,
          time INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS song_play_guild ON song_play (guild_id, time);
        PRAGMA user_version = 20;
        COMMIT;
      `);
    }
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

export { VERSION, SqliteStore };
