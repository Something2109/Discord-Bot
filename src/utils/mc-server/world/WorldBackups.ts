import fs from "node:fs";
import path from "node:path";

type Backup = {
  /** The folder of the backup, named after when it was made. */
  id: string;
  time: Date;
  /** Made by the bot while the server ran, kept apart from the others. */
  auto: boolean;
};

type CopyOptions = {
  auto?: boolean;
  /** Aborted when the copy must be dropped. */
  signal?: AbortSignal;
};

const BACKUPS = ".backups";
const PARTIAL = ".partial-";
const AUTO = "-auto";
const STAMP = /^(\d{4}-\d\d-\d\dT\d\d)-(\d\d)-(\d\d)-(\d{3}Z)(?:-auto)?$/;
/** Locked by the running server, which makes it again. */
const LOCK = "session.lock";

/**
 * The copies of the world folders, in a hidden folder of the world directory.
 */
class WorldBackups {
  /** The backups being copied elsewhere or removed, by any instance: one must not be both at once. */
  private static readonly inUse = new Set<string>();

  /** @param container The folder of the root holding the backups. */
  constructor(private readonly root: string, private readonly container = BACKUPS) {}

  /** True while a backup of the world is copied elsewhere or removed, so they must not be moved. */
  isInUse(folder: string) {
    return this.list(folder).some(({ id }) => WorldBackups.inUse.has(this.pathOf(folder, id)));
  }

  /** The backups of a world, the newest first. */
  list(folder: string): Backup[] {
    const directory = this.directory(folder);
    if (!fs.existsSync(directory)) return [];

    return fs
      .readdirSync(directory)
      .filter((id) => STAMP.test(id))
      .sort()
      .reverse()
      .map((id) => ({ id, time: new Date(id.replace(STAMP, "$1:$2:$3.$4")), auto: id.endsWith(AUTO) }));
  }

  /** Copy a world. */
  async create(folder: string, { auto = false, signal }: CopyOptions = {}) {
    const id = new Date().toISOString().replace(/[:.]/g, "-") + (auto ? AUTO : "");
    await this.copy(path.join(this.root, folder), path.join(this.directory(folder), id), signal);
  }

  /**
   * Remove the oldest backups of a world, and the copies cut off by the bot being killed.
   * @param keep How many backups of the kind to keep, 0 for all of them.
   */
  async prune(folder: string, keep: number, auto: boolean) {
    const directory = this.directory(folder);
    const partial = fs.readdirSync(directory).filter((name) => name.startsWith(PARTIAL));
    for (const name of partial) await fs.promises.rm(path.join(directory, name), { recursive: true, force: true });

    if (keep <= 0) return;
    for (const old of this.list(folder).filter((backup) => backup.auto === auto).slice(keep)) {
      // One being copied elsewhere is removed after the next backup
      await this.use(folder, old.id, (dir) => fs.promises.rm(dir, { recursive: true, force: true }));
    }
  }

  /**
   * Copy the newest backups that are missing somewhere else, and remove the older ones there.
   * @param keep How many of the kind to keep there, 0 for all of them.
   * @returns How many were copied.
   */
  async copyTo(target: WorldBackups, folder: string, keep: number, auto: boolean): Promise<number> {
    const ids = (backups: WorldBackups) =>
      backups.list(folder).filter((backup) => backup.auto === auto).map(({ id }) => id);
    const own = ids(this);
    const there = ids(target);
    if (own.length === 0) return 0;

    const newest = [...new Set([...own, ...there])].sort().reverse().slice(0, keep > 0 ? keep : undefined);
    let copied = 0;
    for (const id of newest.filter((item) => !there.includes(item))) {
      if (await this.use(folder, id, (dir) => this.copy(dir, target.pathOf(folder, id)))) copied++;
    }
    if (fs.existsSync(target.directory(folder))) await target.prune(folder, keep, auto);
    return copied;
  }

  /** @returns False if the backup is already in use, or gone. */
  private async use(folder: string, id: string, work: (dir: string) => Promise<void>): Promise<boolean> {
    const dir = this.pathOf(folder, id);
    if (WorldBackups.inUse.has(dir) || !fs.existsSync(dir)) return false;
    WorldBackups.inUse.add(dir);
    try {
      await work(dir);
      return true;
    } finally {
      WorldBackups.inUse.delete(dir);
    }
  }

  private pathOf(folder: string, id: string) {
    return path.join(this.directory(folder), id);
  }

  /**
   * Copy a backup to a new folder, only there once complete.
   */
  async extract(folder: string, id: string, target: string) {
    await this.copy(path.join(this.directory(folder), id), target);
  }

  private directory(folder: string) {
    return path.join(this.root, this.container, folder);
  }

  /** A copy cut off by the bot exiting must not look like a whole one. */
  private async copy(source: string, target: string, signal?: AbortSignal, again = !!signal): Promise<void> {
    const partial = path.join(path.dirname(target), PARTIAL + path.basename(target));
    await fs.promises.rm(partial, { recursive: true, force: true });
    try {
      await fs.promises.cp(source, partial, {
        recursive: true,
        preserveTimestamps: true,
        filter: (file) => {
          signal?.throwIfAborted();
          return path.basename(file) !== LOCK;
        },
      });
      // The last file may have been copied while the server stopped
      signal?.throwIfAborted();
      await fs.promises.rename(partial, target);
    } catch (error) {
      await fs.promises.rm(partial, { recursive: true, force: true });
      // A running server replaces the file of a player who leaves, even with the saving off
      if (again && (error as NodeJS.ErrnoException).code === "ENOENT") return this.copy(source, target, signal, false);
      throw error;
    }
  }
}

export { BACKUPS, WorldBackups, Backup };
