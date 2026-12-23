import fs from "node:fs";
import path from "node:path";
import type { WorldInfo, WorldStatus } from "../../web/types";
import { SaveError, SaveWorld } from "../WorldSave";
import { WorldBackups } from "./WorldBackups";
import { WorldRecord, WorldRepository } from "./WorldRepository";

type World = Omit<WorldInfo, "modified" | "backups"> & {
  /** When the world was last saved by the server. */
  modified?: Date;
};

type Choice = { name: string; value: string };

const TRASH = ".trash";

/**
 * Manages the Minecraft worlds. The folders in the world directory are the
 * source of truth for which worlds exist, the repository adds their names,
 * descriptions and the guilds allowed to start them.
 * Every command goes through here, never to the disk or the database directly.
 */
class WorldService {
  private readonly copies: WorldBackups;
  /** The worlds being copied, with when they are done. */
  private readonly busy = new Map<string, Promise<unknown>>();

  /**
   * @param root The folder holding the world folders.
   * @param repository Where the world information is saved.
   * @param runningWorld The folder of the world the server runs, if any.
   * @param orphan The pid of a server this bot does not control, if one runs.
   * @param saveWorld How to copy the running world, which is refused without it.
   */
  constructor(
    private readonly root: string,
    private readonly repository: WorldRepository,
    private readonly runningWorld: () => string | undefined = () => undefined,
    private readonly orphan: () => number | undefined = () => undefined,
    private readonly saveWorld?: SaveWorld
  ) {
    this.copies = new WorldBackups(root);
  }

  /**
   * The world folders on the disk, with their status and last save.
   */
  private scan() {
    const found = new Map<string, { status: WorldStatus; modified?: Date }>();
    if (!fs.existsSync(this.root)) return found;

    for (const entry of fs.readdirSync(this.root, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;

      const folder = path.join(this.root, entry.name);
      const levelFile = path.join(folder, "level.dat");
      if (fs.existsSync(levelFile)) {
        found.set(entry.name, {
          status: "ready",
          modified: fs.statSync(levelFile).mtime,
        });
      } else if (fs.readdirSync(folder).length === 0) {
        found.set(entry.name, { status: "new" });
      }
      // Other folders are not worlds
    }
    return found;
  }

  private toWorld(
    folder: string,
    record: WorldRecord | undefined,
    disk: { status: WorldStatus; modified?: Date } | undefined
  ): World {
    return {
      folder,
      name: record?.name ?? folder,
      description: record?.description ?? "",
      guilds: record?.guilds ?? [],
      status: disk?.status ?? "missing",
      modified: disk?.modified,
      running: this.runningWorld() === folder,
    };
  }

  /**
   * All the worlds, or only those a guild is allowed to start, sorted by name.
   * @param guildId The guild, undefined for all the worlds.
   */
  list(guildId?: string): World[] {
    const disk = this.scan();
    const records = new Map(
      this.repository.all().map((record) => [record.folder, record])
    );

    const folders = new Set([...disk.keys(), ...records.keys()]);
    return [...folders]
      .map((folder) => this.toWorld(folder, records.get(folder), disk.get(folder)))
      // An empty guild id, like a direct message, gets no world
      .filter(
        (world) => guildId === undefined || world.guilds.includes(guildId)
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  get(folder: string): World | undefined {
    return this.list().find((world) => world.folder === folder);
  }

  /**
   * Find a world by its folder or its name, or a part of them if only one matches.
   * @param guildId Only look in the worlds this guild is allowed to start.
   * @returns The world, or the reason it cannot be found.
   */
  find(query: string, guildId?: string): World | string {
    const worlds = this.list(guildId);
    const lower = query.toLowerCase();

    const ambiguous = (matches: World[]) =>
      `More than one world matches "${query}": ${matches
        .map((world) => `${world.name} (${world.folder})`)
        .join(", ")}`;

    const byFolder = worlds.find((world) => world.folder === query);
    if (byFolder) return byFolder;

    const byName = worlds.filter((world) => world.name.toLowerCase() === lower);
    if (byName.length === 1) return byName[0];
    if (byName.length > 1) return ambiguous(byName);

    const partial = worlds.filter(
      (world) =>
        world.folder.toLowerCase().includes(lower) ||
        world.name.toLowerCase().includes(lower)
    );
    if (partial.length === 1) return partial[0];
    if (partial.length > 1) return ambiguous(partial);

    return `No world matches "${query}"`;
  }

  /**
   * The world to start when none is named: the last one if allowed, else the first available.
   * @param guildId Only among the worlds this guild is allowed to start.
   * @returns The world, or how to get one.
   */
  choose(last: string, guildId?: string): World | string {
    const available = this.list(guildId).filter((world) => world.status !== "missing");
    const world = available.find((item) => item.folder === last) ?? available[0];
    if (world) return world;

    if (this.list().some((item) => item.status !== "missing") && guildId !== undefined) {
      return "No world is available for this server, an admin can add one with /world allow";
    }
    return guildId === undefined
      ? "There is no world yet, create one with world new <folder> in the console"
      : "There is no world yet, the bot owner has to create one first";
  }

  /**
   * True if the guild is allowed to start the world.
   */
  canUse(guildId: string | undefined, folder: string) {
    return !!guildId && !!this.repository.get(folder)?.guilds.includes(guildId);
  }

  /**
   * The worlds matching what the user typed, for the autocomplete.
   * @param guildId Only suggest the worlds this guild is allowed to start.
   */
  suggest(typed: string, guildId?: string): Choice[] {
    const lower = typed.toLowerCase();
    return this.list(guildId)
      .filter(
        (world) =>
          world.status !== "missing" &&
          (world.folder.toLowerCase().includes(lower) ||
            world.name.toLowerCase().includes(lower))
      )
      .map((world) => ({
        name: world.name === world.folder ? world.name : `${world.name} (${world.folder})`,
        value: world.folder,
      }));
  }

  /**
   * The saved information of a world, created from the folder name if none.
   */
  private record(folder: string): WorldRecord {
    return (
      this.repository.get(folder) ?? {
        folder,
        name: folder,
        description: "",
        guilds: [],
      }
    );
  }

  rename(folder: string, name: string) {
    this.repository.save({ ...this.record(folder), name });
  }

  describe(folder: string, description: string) {
    this.repository.save({ ...this.record(folder), description });
  }

  /**
   * Allow a guild to start a world.
   * @returns False if it was already allowed.
   */
  allow(guildId: string, folder: string) {
    this.repository.save(this.record(folder));
    return this.repository.allow(guildId, folder);
  }

  /**
   * @returns False if the guild was not allowed.
   */
  deny(guildId: string, folder: string) {
    return this.repository.deny(guildId, folder);
  }

  /**
   * Create an empty world folder: the server generates the world
   * when it is started with it.
   * @returns The new world, or the reason it cannot be created.
   */
  create(folder: string, name?: string): World | string {
    if (!/^[\w-][\w .-]*$/.test(folder)) {
      return "A world folder can only have letters, digits, spaces, '.', '_' and '-'";
    }
    if (fs.existsSync(path.join(this.root, folder))) {
      return `The folder ${folder} already exists`;
    }

    fs.mkdirSync(path.join(this.root, folder), { recursive: true });
    this.repository.save({ folder, name: name ?? folder, description: "" });
    return this.get(folder)!;
  }

  /**
   * Move a world to the trash folder, never deleting it, and forget its information.
   * @returns Where it was moved, or the reason it cannot be.
   */
  trash(folder: string): { movedTo?: string } | string {
    if (this.runningWorld() === folder) {
      return "Stop the server before removing the world it runs";
    }

    if (this.isBusy(folder)) return `The world ${folder} is being copied, try again in a moment`;

    const movedTo = this.moveToTrash(folder);
    if (!movedTo && !this.repository.get(folder)) return `No world in the folder ${folder}`;

    this.repository.remove(folder);
    return { movedTo };
  }

  /** @returns Where the world was moved, undefined without its folder. */
  private moveToTrash(folder: string) {
    const source = path.join(this.root, folder);
    if (!fs.existsSync(source)) return undefined;

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const target = path.join(this.root, TRASH, `${folder}-${stamp}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.renameSync(source, target);
    return target;
  }

  /** The backups of a world, the newest first. */
  backups(folder: string) {
    return this.copies.list(folder);
  }

  /** True while the world is copied: it must not be started or moved. */
  isBusy(folder: string) {
    return this.busy.has(folder);
  }

  /** Resolves once no world is copied, before the bot exits. */
  async settled() {
    await Promise.allSettled(this.busy.values());
  }

  /** @param live The world may be running. */
  private refuseCopy(folder: string, live = false) {
    const pid = this.orphan();
    if (pid) return `A server the bot does not control is running (pid ${pid}), stop it first`;
    if (!live && this.runningWorld() === folder) return "Stop the server before copying the world it runs";
    if (this.isBusy(folder)) return `The world ${folder} is being copied, try again in a moment`;
  }

  private async hold<T>(folder: string, work: () => Promise<T>) {
    const done = work();
    this.busy.set(folder, done);
    try {
      return await done;
    } finally {
      this.busy.delete(folder);
    }
  }

  /**
   * @param keep How many backups of this kind to keep, 0 for all of them.
   * @param auto Made by the bot while the server runs.
   * @returns Why it is refused, if it is.
   */
  async backup(folder: string, keep: number, auto = false): Promise<string | undefined> {
    const { saveWorld } = this;
    const refused = this.refuseCopy(folder, !!saveWorld);
    if (refused) return refused;
    if (!fs.existsSync(path.join(this.root, folder, "level.dat"))) {
      return `There is nothing to back up in ${folder}`;
    }

    const copy = (signal?: AbortSignal) => this.copies.create(folder, { auto, signal });
    const running = this.runningWorld() === folder;
    try {
      await this.hold(folder, async () => {
        await (running && saveWorld ? saveWorld(copy) : copy());
        // Once the server saves again: deleting a big copy takes a while
        await this.copies.prune(folder, keep, auto);
      });
    } catch (error) {
      if (error instanceof SaveError) return error.message;
      throw error;
    }
  }

  /**
   * Back up the world the server just closed. A copy of it dropped by the stop is
   * waited for, and the world is never free to start in between.
   * @returns Why it is refused, if it is.
   */
  async backupStopped(folder: string, keep: number) {
    const dropped = this.busy.get(folder);
    if (dropped) await Promise.allSettled([dropped]);
    return this.backup(folder, keep);
  }

  /**
   * Replace a world by one of its backups, the current one goes to the trash.
   * @returns Where it was moved, or the reason it cannot be restored.
   */
  async restore(folder: string, id: string): Promise<{ movedTo?: string } | string> {
    const refused = this.refuseCopy(folder);
    if (refused) return refused;
    if (!this.backups(folder).some((backup) => backup.id === id)) return `There is no backup ${id} of ${folder}`;

    return this.hold(folder, async () => {
      // Copied first, so a failed copy leaves the world as it is
      const ready = path.join(this.root, `.restoring-${folder}`);
      await this.copies.extract(folder, id, ready);
      const movedTo = this.moveToTrash(folder);
      await fs.promises.rename(ready, path.join(this.root, folder));
      return { movedTo };
    });
  }

  /**
   * The size of a world on the disk, in bytes.
   */
  size(folder: string): number {
    const measure = (target: string): number => {
      const stat = fs.statSync(target);
      if (!stat.isDirectory()) return stat.size;
      return fs
        .readdirSync(target)
        .reduce((sum, name) => sum + measure(path.join(target, name)), 0);
    };

    const target = path.join(this.root, folder);
    return fs.existsSync(target) ? measure(target) : 0;
  }
}

export { WorldService, World };
