import path from "node:path";
import { SettingStore } from "../Config";
import { RuleStore } from "../command/Rules";
import { Autoplay } from "./Autoplay";
import { ChatLinkStore, chatLinks } from "./ChatLinks";
import { sqliteRules } from "./SqliteRules";
import { Logger } from "../Logger";
import { DatabaseBackups } from "./DatabaseBackups";
import { GamePlans } from "./GamePlans";
import { GuildData } from "./GuildData";
import { importJson } from "./JsonImport";
import { MinecraftLinks } from "./MinecraftLinks";
import { PlayerDeaths } from "./PlayerDeaths";
import { PlaySessions } from "./PlaySessions";
import { SavedQueues } from "./SavedQueues";
import { SongPlays } from "./SongPlays";
import { SqliteStore, VERSION } from "./Store";
import { VoteSkip } from "./VoteSkip";
import { SqliteLastWorlds } from "./LastWorlds";
import { LegacyWorlds } from "./LegacyWorlds";
import { SummaryStore, weeklySummaries } from "./WeeklySummaries";

/**
 * The database class.
 * Contains and manages the list of guild data, saved in database/bot.sqlite.
 * Access the guild data contained by using the guild id as the key to access the data.
 */
class Database {
  private static list?: { [guildId: string]: GuildData };
  private static path = path.join(".", "database");
  private static sqlite?: SqliteStore;
  private static readonly logger = new Logger("DTB");

  static get guilds() {
    if (!this.list) this.initiate();
    return this.list!;
  }

  private static get file() {
    return path.join(this.path, "bot.sqlite");
  }

  /**
   * The copies of the database, in database/backups.
   */
  static get backups() {
    return new DatabaseBackups(this.file);
  }

  private static get store() {
    if (!this.sqlite) {
      this.backups.beforeOpen(VERSION);
      this.sqlite = new SqliteStore(this.file);
      // The data of the old json database, if any, is moved in once
      importJson(this.sqlite, this.path);
    }
    return this.sqlite;
  }

  /**
   * The Minecraft worlds of the old tables, read once to move them to the guild folders.
   */
  static get legacyWorlds() {
    return new LegacyWorlds(this.store);
  }

  /**
   * The world last run by the bot and by each guild.
   */
  static get lastWorlds() {
    return new SqliteLastWorlds(this.store);
  }

  /**
   * When the players were in the Minecraft worlds.
   */
  static get playSessions() {
    return new PlaySessions(this.store);
  }

  /**
   * When the players died in the Minecraft worlds.
   */
  static get playerDeaths() {
    return new PlayerDeaths(this.store);
  }

  /**
   * The music to go on with after the bot restarts.
   */
  static get savedQueues() {
    return new SavedQueues(this.store);
  }

  /**
   * When people want to play Minecraft.
   */
  static get gamePlans() {
    return new GamePlans(this.store);
  }

  /**
   * The songs played.
   */
  static get songPlays() {
    return new SongPlays(this.store);
  }

  /**
   * The songs to go on with when a queue ends.
   */
  static get autoplay() {
    return new Autoplay(this.store);
  }

  /**
   * Which player of Minecraft each user is.
   */
  static get minecraftLinks() {
    return new MinecraftLinks(this.store);
  }

  /**
   * Who votes to skip a song.
   */
  static get voteSkip() {
    return new VoteSkip(this.store);
  }

  /**
   * The settings changed while the bot runs.
   */
  static get settings(): SettingStore {
    const db = this.store.db;
    return {
      get(name) {
        const row = db.prepare("SELECT value FROM setting WHERE name = ?").get(name);
        return (row as { value: string } | undefined)?.value;
      },
      set(name, value) {
        db.prepare(
          "INSERT INTO setting (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value"
        ).run(name, value);
      },
      delete(name) {
        db.prepare("DELETE FROM setting WHERE name = ?").run(name);
      },
    };
  }

  /**
   * The rules each guild sets for the commands.
   */
  static get commandRules(): RuleStore {
    return sqliteRules(this.store);
  }

  /**
   * The channels sharing the chat of the Minecraft server.
   */
  static get chatLinks(): ChatLinkStore {
    return chatLinks(this.store);
  }

  /**
   * The channels getting a summary every week.
   */
  static get weeklySummaries(): SummaryStore {
    return weeklySummaries(this.store);
  }

  /**
   * Load the guild list again from the database.
   */
  static initiate() {
    const store = this.store;
    const list: { [guildId: string]: GuildData } = {};

    for (const guildId of store.guildIds) {
      list[guildId] = new GuildData(guildId, store);
    }
    this.list = list;
  }

  /**
   * Use another database folder.
   * @param folderPath The path to load.
   */
  static use(folderPath: string) {
    this.path = folderPath;
    this.sqlite = undefined;
    this.list = undefined;
  }

  /**
   * Add the guild with the given id to the database.
   * @param guildId The id to add.
   * @returns The id if success else undefined.
   */
  static add(guildId: string) {
    if (this.guilds[guildId]) return undefined;

    this.store.addGuild(guildId);
    this.guilds[guildId] = new GuildData(guildId, this.store);

    this.logger.log(`Added the guild ${guildId} to the database`);
    return guildId;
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
    return guildId ? this.guilds[guildId] : undefined;
  }

  /**
   * Remove the guild with the given id from the database.
   * @param guildId The id to remove.
   * @returns The id if success else undefined.
   */
  static remove(guildId: string) {
    if (!this.guilds[guildId]) return undefined;

    this.store.removeGuild(guildId);
    delete this.guilds[guildId];

    this.logger.log(`Removed the guild ${guildId} from the database`);
    return guildId;
  }
}

export { Database };
