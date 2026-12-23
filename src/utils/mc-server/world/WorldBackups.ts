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
const AUTO = "-auto";
const STAMP = /^(\d{4}-\d\d-\d\dT\d\d)-(\d\d)-(\d\d)-(\d{3}Z)(?:-auto)?$/;
/** Locked by the running server, which makes it again. */
const LOCK = "session.lock";

/**
 * The copies of the world folders, in a hidden folder of the world directory.
 */
class WorldBackups {
  constructor(private readonly root: string) {}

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

  /**
   * Copy a world, then remove its oldest backups of the same kind.
   * @param keep How many backups to keep, 0 for all of them.
   */
  async create(folder: string, keep: number, { auto = false, signal }: CopyOptions = {}) {
    const id = new Date().toISOString().replace(/[:.]/g, "-") + (auto ? AUTO : "");
    await this.copy(path.join(this.root, folder), path.join(this.directory(folder), id), signal);

    if (keep <= 0) return;
    for (const old of this.list(folder).filter((backup) => backup.auto === auto).slice(keep)) {
      await fs.promises.rm(path.join(this.directory(folder), old.id), { recursive: true, force: true });
    }
  }

  /**
   * Copy a backup to a new folder, only there once complete.
   */
  async extract(folder: string, id: string, target: string) {
    await this.copy(path.join(this.directory(folder), id), target);
  }

  private directory(folder: string) {
    return path.join(this.root, BACKUPS, folder);
  }

  /** A copy cut off by the bot exiting must not look like a whole one. */
  private async copy(source: string, target: string, signal?: AbortSignal) {
    const partial = path.join(path.dirname(target), `.partial-${path.basename(target)}`);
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
      throw error;
    }
  }
}

export { WorldBackups, Backup };
