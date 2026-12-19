import { GuildData } from "./GuildData";
import { SqliteStore } from "./Sqlite/Store";
import fs from "fs";
import path from "node:path";
import { Logger } from "../Logger";

/**
 * The database class.
 * Contains and manages the list of guild data.
 * Access the guild data contained by using the guild id as the key to access the data.
 */
class Database {
  private static list: {
    [guild_id: string]: GuildData;
  };
  private static path = path.join(".", "database");
  private static store?: SqliteStore;
  private static readonly logger = new Logger("DTB");

  static get guilds(): typeof this.list {
    if (!this.list) {
      this.initiate();
    }
    return this.list;
  }

  /**
   * Load the database with the new instance.
   * Remove the old one if has.
   */
  static initiate() {
    this.list = this.create();
  }

  /**
   * Add a database path to the instance.
   * @param folderPath The path to load.
   */
  static use(folderPath: string) {
    this.path = folderPath;
    this.store = undefined;
  }

  /**
   * The sqlite store if the database is set to use sqlite (DB_TYPE=sqlite),
   * else undefined for the json files.
   */
  private static get sqlite() {
    if (process.env.DB_TYPE !== "sqlite") return undefined;

    this.store ??= new SqliteStore(path.join(this.path, "bot.sqlite"));
    return this.store;
  }

  /**
   * Create a new instance of guild list and return it.
   * @returns An instance of the database.
   */
  private static create() {
    const newGuilds: typeof this.list = {};
    const store = this.sqlite;
    fs.mkdirSync(this.path, { recursive: true });

    const guildList =
      store?.guildIds ??
      fs
        .readdirSync(this.path)
        .filter((name) =>
          fs.lstatSync(path.join(this.path, name)).isDirectory()
        );

    guildList.forEach((guildId) => {
      newGuilds[guildId] = new GuildData(guildId, this.path, store);
    });
    return newGuilds;
  }

  /**
   * Add the guild with the given id to the database.
   * @param guildId The id to add.
   * @returns The id if success else undefined.
   */
  static add(guildId: string) {
    if (this.guilds[guildId] == undefined) {
      const store = this.sqlite;
      if (store) {
        store.addGuild(guildId);
      } else {
        fs.mkdirSync(path.join(this.path, guildId), { recursive: true });
      }
      this.guilds[guildId] = new GuildData(guildId, this.path, store);

      this.logger.log(`Added the guild ${guildId} to the database`);
      return guildId;
    }
    return undefined;
  }

  static get guildList() {
    return Object.keys(this.guilds);
  }

  /**
   * Get the guild data from the id.
   * @param guildId The id to get data.
   * @returns The data of the guild if database contains else undefined.
   */
  static get(guildId?: string) {
    if (guildId && this.guilds[guildId] !== undefined) {
      return this.guilds[guildId];
    }
    return undefined;
  }

  /**
   * Remove the guild with the given id from the database.
   * @param guildId The id to remove.
   * @returns The id if success else undefined.
   */
  static remove(guildId: string) {
    if (this.guilds[guildId] !== undefined) {
      const store = this.sqlite;
      if (store) {
        store.removeGuild(guildId);
      } else {
        fs.rmSync(path.join(this.path, guildId), {
          recursive: true,
          force: true,
        });
      }
      delete this.guilds[guildId];

      this.logger.log(`Removed the guild ${guildId} to the database`);
      return guildId;
    }
    return undefined;
  }
}

export { Database };
