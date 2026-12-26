import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Logger } from "../Logger";

const KEPT = 7;
const DAY = 24 * 60 * 60 * 1000;
const CHECK_TIME = 60 * 60 * 1000;
const NAME = /^bot-.*\.sqlite$/;

/**
 * The copies of the sqlite file, made while the bot runs.
 * A failed copy is logged and never stops the bot.
 */
class DatabaseBackups {
  private readonly folder: string;
  private readonly logger = new Logger("DTB");

  constructor(private readonly file: string) {
    this.folder = path.join(path.dirname(file), "backups");
  }

  /** The backups, the newest first. */
  list(): string[] {
    if (!fs.existsSync(this.folder)) return [];
    return fs
      .readdirSync(this.folder)
      .filter((name) => NAME.test(name))
      .sort()
      .reverse()
      .map((name) => path.join(this.folder, name));
  }

  /**
   * Back up before the file is opened, always when its tables are about to change.
   * @param version The version of the tables this bot uses.
   */
  beforeOpen(version: number) {
    this.attempt(() => {
      if (!fs.existsSync(this.file)) return;
      if (this.version() < version || this.due()) this.create();
    });
  }

  /**
   * Back up if the newest one is a day old. A bot crashing again and again
   * would otherwise replace every good backup at its starts.
   */
  daily() {
    this.attempt(() => {
      if (this.due()) this.create();
    });
  }

  /** Check every hour, as a timer of a day starts over with the bot. */
  schedule() {
    setInterval(() => this.daily(), CHECK_TIME).unref();
  }

  private due() {
    const [newest] = this.list();
    return !newest || Date.now() - fs.statSync(newest).mtimeMs >= DAY;
  }

  private version() {
    return this.read((db) => Number(db.prepare("PRAGMA user_version").get()!.user_version));
  }

  private create() {
    fs.mkdirSync(this.folder, { recursive: true });
    const target = path.join(this.folder, `bot-${new Date().toISOString().replace(/[:.]/g, "-")}.sqlite`);
    // Named as a backup only once it is whole
    const partial = `${target}.partial`;
    try {
      this.read((db) => db.prepare("VACUUM INTO ?").run(partial));
      fs.renameSync(partial, target);
    } catch (error) {
      fs.rmSync(partial, { force: true });
      throw error;
    }
    this.logger.log(`Backed up the database to ${target}`);
    for (const old of this.list().slice(KEPT)) fs.rmSync(old);
  }

  private read<T>(use: (db: DatabaseSync) => T): T {
    const db = new DatabaseSync(this.file, { readOnly: true });
    try {
      return use(db);
    } finally {
      db.close();
    }
  }

  private attempt(work: () => void) {
    try {
      work();
    } catch (error) {
      this.logger.error(error, "Cannot back up the database");
    }
  }
}

export { DatabaseBackups, KEPT, NAME };
