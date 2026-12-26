import fs from "node:fs";
import path from "node:path";
import { KEPT, NAME } from "../database/DatabaseBackups";
import { Logger } from "../Logger";
import { AUTO_KEPT } from "../mc-server/ServerBackups";
import { BACKUPS, WorldBackups } from "../mc-server/world/WorldBackups";
import { isGuildId } from "../mc-server/world/worldId";

type MirrorOptions = {
  /** The folder on the other disk, undefined to copy nothing. */
  folder: () => string | undefined;
  worldRoot: string;
  /** How many backups made by hand or by a stop are kept of each world, 0 for all. */
  worldsKept: () => number;
  /** The backups of the database. */
  database: () => string[];
};

const PARTIAL = ".partial";

const foldersIn = (folder: string) =>
  fs.existsSync(folder)
    ? fs.readdirSync(folder, { withFileTypes: true }).filter((item) => item.isDirectory()).map(({ name }) => name)
    : [];

/**
 * Copies the finished backups to another disk. It never removes the last copies of
 * something gone from this one: only a newer backup of the same world replaces an old one.
 */
class BackupMirror {
  private readonly logger = new Logger("BAK");
  private running = false;
  /** The last problem of each part, logged once and not at every try. */
  private readonly problems = new Map<string, string>();

  constructor(private readonly options: MirrorOptions) {}

  /** Called every few minutes. */
  async tick() {
    const folder = this.options.folder();
    if (!folder || this.running) return;
    this.running = true;
    try {
      const ready = await this.attempt("folder", async () => {
        // Not made here: with the disk unplugged, it could be made on this one
        if (!fs.existsSync(folder)) throw new Error(`the folder ${folder} does not exist, make it or plug its disk in`);
      });
      if (!ready) return;
      await this.attempt("database", () => this.copyDatabase(path.join(folder, "database")));
      for (const { guildId, world } of this.worlds()) {
        await this.attempt(`world ${guildId}/${world}`, () => this.copyWorld(folder, guildId, world));
      }
    } catch (error) {
      this.logger.error(error, "Cannot read the backups to copy");
    } finally {
      this.running = false;
    }
  }

  private worlds() {
    const { worldRoot } = this.options;
    return foldersIn(worldRoot)
      .filter(isGuildId)
      .flatMap((guildId) =>
        foldersIn(path.join(worldRoot, guildId, BACKUPS)).map((world) => ({ guildId, world }))
      );
  }

  private async copyWorld(folder: string, guildId: string, world: string) {
    const from = new WorldBackups(path.join(this.options.worldRoot, guildId));
    const to = new WorldBackups(path.join(folder, "worlds", guildId), "");
    const copied =
      (await from.copyTo(to, world, this.options.worldsKept(), false)) +
      (await from.copyTo(to, world, AUTO_KEPT, true));
    if (copied > 0) this.logger.log(`Copied ${copied} backups of the world ${guildId}/${world} to ${folder}`);
  }

  private async copyDatabase(target: string) {
    const own = this.options.database();
    if (own.length === 0) return;
    await fs.promises.mkdir(target, { recursive: true });
    const there = fs.readdirSync(target).filter((name) => NAME.test(name));
    const names = [...new Set([...there, ...own.map((file) => path.basename(file))])].sort().reverse();

    for (const file of own) {
      const name = path.basename(file);
      if (there.includes(name) || !names.slice(0, KEPT).includes(name)) continue;
      const partial = path.join(target, name + PARTIAL);
      try {
        await fs.promises.copyFile(file, partial);
        // Named as a backup only once it is whole
        await fs.promises.rename(partial, path.join(target, name));
      } catch (error) {
        await fs.promises.rm(partial, { force: true });
        throw error;
      }
      this.logger.log(`Copied the backup ${name} of the database to ${target}`);
    }
    for (const old of names.slice(KEPT)) await fs.promises.rm(path.join(target, old), { force: true });
  }

  /** @returns False if it failed: the other parts are still copied, and this one is tried again. */
  private async attempt(part: string, work: () => Promise<void>) {
    try {
      await work();
      this.problems.delete(part);
      return true;
    } catch (error) {
      const { message } = error as Error;
      if (this.problems.get(part) !== message) this.logger.error(error, `Cannot copy the backups (${part})`);
      this.problems.set(part, message);
      return false;
    }
  }
}

export { BackupMirror };
