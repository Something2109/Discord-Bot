import fs from "node:fs";
import path from "node:path";
import type { WorldInfo } from "../../web/types";
import { SaveError, SaveWorld } from "../WorldSave";
import { isServerFile } from "./guildFolder";
import { WorldBackups } from "./WorldBackups";
import { readWorldFile, WORLD_FILE, writeWorldFile } from "./WorldFile";
import { GUILD_FOLDER, isGuildId, parseWorldId, worldId } from "./worldId";

type World = Omit<WorldInfo, "modified" | "backups" | "fileError"> & {
  /** When the world was last saved by the server. */
  modified?: Date;
};

type Choice = { name: string; value: string };

/** Where a world id leads on the disk. */
type Place = { guild: string; folder: string; dir: string; parent: string };

const TRASH = ".trash";
const BACKUPS = ".backups";
// Windows drops a dot or a space at the end, so "mods." would be the folder mods
const FOLDER = /^[\w-](?:[\w .-]*[\w-])?$/;

/**
 * Manages the Minecraft worlds. The disk is the source of truth: a world is a
 * folder of the guild folder it belongs to (or of the root, for the old ones),
 * and its name, description and version are in its bot-world.json.
 * Every command goes through here, never to the disk directly.
 */
class WorldService {
  /** The worlds being copied, with when they are done. */
  private readonly busy = new Map<string, Promise<unknown>>();

  /**
   * @param root The folder holding the guild folders.
   * @param runningWorld The id of the world the server runs, if any.
   * @param orphan The pid of a server this bot does not control, if one runs.
   * @param saveWorld How to copy the running world, which is refused without it.
   * @param prepareGuild Called before a guild folder gets its first world or one is moved in.
   */
  constructor(
    private readonly root: string,
    private readonly runningWorld: () => string | undefined = () => undefined,
    private readonly orphan: () => number | undefined = () => undefined,
    private readonly saveWorld?: SaveWorld,
    private readonly prepareGuild?: (guildId: string) => void
  ) {}

  /**
   * Where an id leads, undefined if it is not a world id: ids come from users,
   * so nothing leaves the root through them.
   */
  private place(id: string): Place | undefined {
    const { guildId, folder } = parseWorldId(id);
    if (guildId && !isGuildId(guildId)) return undefined;
    if (!FOLDER.test(folder)) return undefined;
    // The folders and files of the server beside the worlds of a guild
    if (guildId && isServerFile(folder)) return undefined;

    const parent = path.join(this.root, guildId);
    return { guild: guildId, folder, dir: path.join(parent, folder), parent };
  }

  private mustPlace(id: string) {
    const place = this.place(id);
    if (!place) throw new Error(`No world ${id}`);
    return place;
  }

  /** The world folders of a folder: those with a save, or empty ones. */
  private scanFolder(parent: string, guild: string, found: World[]) {
    for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      // An empty plugins or mods folder would look like a new world
      if (guild && isServerFile(entry.name)) continue;

      const dir = path.join(parent, entry.name);
      const levelFile = path.join(dir, "level.dat");
      if (fs.existsSync(levelFile)) {
        found.push(this.toWorld(guild, entry.name, "ready", fs.statSync(levelFile).mtime));
        continue;
      }
      // The folder of a guild at the root, whose own folders are worlds
      if (!guild && GUILD_FOLDER.test(entry.name)) {
        this.scanFolder(dir, entry.name, found);
      } else if (fs.readdirSync(dir).every((name) => name === WORLD_FILE)) {
        found.push(this.toWorld(guild, entry.name, "new"));
      }
      // Other folders are not worlds
    }
  }

  private toWorld(guild: string, folder: string, status: World["status"], modified?: Date): World {
    const id = worldId(guild, folder);
    const { meta } = readWorldFile(path.join(this.root, guild, folder));
    return {
      id,
      guild,
      folder,
      name: meta.name ?? folder,
      description: meta.description ?? "",
      version: meta.version,
      status,
      modified,
      running: this.runningWorld() === id,
    };
  }

  /**
   * All the worlds, or only those of a guild, sorted by name.
   * @param guildId The guild, undefined for all the worlds. An empty one, like a direct message, gets none.
   */
  list(guildId?: string): World[] {
    const found: World[] = [];
    if (fs.existsSync(this.root)) this.scanFolder(this.root, "", found);

    return found
      .filter((world) => guildId === undefined || (guildId !== "" && world.guild === guildId))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  get(id: string): World | undefined {
    return this.list().find((world) => world.id === id);
  }

  /**
   * Find a world by its id, folder or name, or a part of them if only one matches.
   * @param guildId Only look in the worlds of this guild.
   * @returns The world, or the reason it cannot be found.
   */
  find(query: string, guildId?: string): World | string {
    const worlds = this.list(guildId);
    const lower = query.toLowerCase();

    const ambiguous = (matches: World[]) =>
      `More than one world matches "${query}": ${matches.map((world) => `${world.name} (${world.id})`).join(", ")}`;
    const only = (matches: World[]) => (matches.length > 1 ? ambiguous(matches) : matches[0]);

    const byId = worlds.find((world) => world.id === query);
    if (byId) return byId;

    const byFolder = worlds.filter((world) => world.folder === query);
    if (byFolder.length) return only(byFolder);

    const byName = worlds.filter((world) => world.name.toLowerCase() === lower);
    if (byName.length) return only(byName);

    const partial = worlds.filter(
      (world) => world.folder.toLowerCase().includes(lower) || world.name.toLowerCase().includes(lower)
    );
    if (partial.length) return only(partial);

    return `No world matches "${query}"`;
  }

  /**
   * The world to start when none is named: the last one if available, else the first.
   * A world not in a guild is never chosen: it has no whitelist of its own.
   * @param guildId Only among the worlds of this guild.
   * @returns The world, or how to get one.
   */
  choose(last: string, guildId?: string): World | string {
    const available = this.list(guildId).filter((world) => world.guild);
    const world = available.find((item) => item.id === last) ?? available[0];
    if (world) return world;

    return guildId === undefined
      ? "There is no world yet, create one with world new <guild> <folder> in the console"
      : "There is no world for this server yet, the bot owner has to create one first";
  }

  /**
   * True if the world is in the guild.
   */
  canUse(guildId: string | undefined, id: string) {
    return !!guildId && !!this.place(id) && parseWorldId(id).guildId === guildId;
  }

  /**
   * The worlds matching what the user typed, for the autocomplete.
   * @param guildId Only suggest the worlds of this guild.
   */
  suggest(typed: string, guildId?: string): Choice[] {
    const lower = typed.toLowerCase();
    return this.list(guildId)
      .filter((world) => world.folder.toLowerCase().includes(lower) || world.name.toLowerCase().includes(lower))
      .map((world) => {
        const name = world.name === world.folder ? world.name : `${world.name} (${world.folder})`;
        // Among the worlds of every guild, two may have the same name
        const guild = guildId === undefined ? ` · ${world.guild || "not in a server"}` : "";
        return { name: name + guild, value: world.id };
      });
  }

  rename(id: string, name: string) {
    writeWorldFile(this.mustPlace(id).dir, { name });
  }

  describe(id: string, description: string) {
    writeWorldFile(this.mustPlace(id).dir, { description });
  }

  setVersion(id: string, version: string) {
    writeWorldFile(this.mustPlace(id).dir, { version });
  }

  /**
   * What is wrong in the file of the world, if anything.
   */
  fileError(id: string): string | undefined {
    const place = this.place(id);
    return place ? readWorldFile(place.dir).error : undefined;
  }

  /**
   * Why the file of a world must not be written now, if it must not.
   */
  cannotWrite(world: Pick<World, "id" | "name">): string | undefined {
    // Writing over a broken file would drop what is in it
    const error = this.fileError(world.id);
    return error ? `The file of ${world.name} is broken (${error}), fix it first` : undefined;
  }

  /**
   * Create an empty world folder: the server generates the world
   * when it is started with it.
   * @param guildId The guild of the world, empty for none.
   * @returns The new world, or the reason it cannot be created.
   */
  create(guildId: string, folder: string, name?: string): World | string {
    if (guildId && !isGuildId(guildId)) return `${guildId} is not a server id`;
    if (!FOLDER.test(folder)) {
      return "A world folder can only have letters, digits, spaces, '.', '_' and '-', " +
        "and cannot end with a space or '.'";
    }
    // Until the server saves it, the empty folder would be taken for a guild folder
    if (!guildId && isGuildId(folder)) return "A world not in a server cannot be named like a server id";
    if (guildId && isServerFile(folder)) return `The name ${folder} is used by the server, choose another one`;

    const place = this.mustPlace(worldId(guildId, folder));
    if (fs.existsSync(place.dir)) return `The folder ${folder} already exists`;

    // What it copies has the names of the server files, which no world has
    if (guildId) this.prepareGuild?.(guildId);
    fs.mkdirSync(place.dir, { recursive: true });
    if (name) writeWorldFile(place.dir, { name });
    return this.get(worldId(guildId, folder))!;
  }

  /**
   * Move a world and its backups to the folder of another guild.
   * @param guildId The new guild, empty for none.
   * @returns The world once moved, or the reason it cannot be.
   */
  move(id: string, guildId: string): World | string {
    const from = this.place(id);
    if (!from || !fs.existsSync(from.dir)) return `No world ${id}`;
    if (guildId && !isGuildId(guildId)) return `${guildId} is not a server id`;

    const pid = this.orphan();
    if (pid) return `A server the bot does not control is running (pid ${pid}), stop it first`;
    if (this.runningWorld() === id) return "Stop the server before moving the world it runs";
    if (this.isBusy(id)) return `The world ${id} is being copied, try again in a moment`;
    if (from.guild === guildId) return `The world ${id} is already in this server`;
    if (!guildId && isGuildId(from.folder)) return "A world not in a server cannot be named like a server id";
    if (guildId && isServerFile(from.folder)) {
      return `The name ${from.folder} is used by the server, rename the folder of the world first`;
    }

    const targetId = worldId(guildId, from.folder);
    const to = this.mustPlace(targetId);
    if (fs.existsSync(to.dir)) {
      return `${guildId ? `The server ${guildId}` : "The root"} already has a world in the folder ${from.folder}`;
    }

    // What it copies has the names of the server files, which no world has
    if (guildId) this.prepareGuild?.(guildId);
    fs.mkdirSync(to.parent, { recursive: true });
    fs.renameSync(from.dir, to.dir);

    const copies = path.join(from.parent, BACKUPS, from.folder);
    if (fs.existsSync(copies)) {
      try {
        fs.mkdirSync(path.join(to.parent, BACKUPS), { recursive: true });
        fs.renameSync(copies, path.join(to.parent, BACKUPS, from.folder));
      } catch (error) {
        // The world already moved: say where each part is, to finish by hand
        const reason = (error as Error).message;
        throw new Error(`the world moved to ${to.dir}, but its backups stayed in ${copies}: ${reason}`);
      }
    }
    return this.get(targetId)!;
  }

  /**
   * Move a world to the trash folder of its guild, never deleting it.
   * @returns Where it was moved, or the reason it cannot be.
   */
  trash(id: string): { movedTo?: string } | string {
    const place = this.place(id);
    if (!place || !fs.existsSync(place.dir)) return `No world ${id}`;
    if (this.runningWorld() === id) return "Stop the server before removing the world it runs";
    if (this.isBusy(id)) return `The world ${id} is being copied, try again in a moment`;

    return { movedTo: this.moveToTrash(place) };
  }

  /** @returns Where the world was moved, undefined without its folder. */
  private moveToTrash({ dir, parent, folder }: Place) {
    if (!fs.existsSync(dir)) return undefined;

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const target = path.join(parent, TRASH, `${folder}-${stamp}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.renameSync(dir, target);
    return target;
  }

  /** The backups of a world, the newest first. */
  backups(id: string) {
    const place = this.place(id);
    return place ? new WorldBackups(place.parent).list(place.folder) : [];
  }

  /** True while the world is copied: it must not be started or moved. */
  isBusy(id: string) {
    return this.busy.has(id);
  }

  /** Resolves once no world is copied, before the bot exits. */
  async settled() {
    await Promise.allSettled(this.busy.values());
  }

  /** @param live The world may be running. */
  private refuseCopy(id: string, live = false) {
    const pid = this.orphan();
    if (pid) return `A server the bot does not control is running (pid ${pid}), stop it first`;
    if (!live && this.runningWorld() === id) return "Stop the server before copying the world it runs";
    if (this.isBusy(id)) return `The world ${id} is being copied, try again in a moment`;
  }

  private async hold<T>(id: string, work: () => Promise<T>) {
    const done = work();
    this.busy.set(id, done);
    try {
      return await done;
    } finally {
      this.busy.delete(id);
    }
  }

  /**
   * @param keep How many backups of this kind to keep, 0 for all of them.
   * @param auto Made by the bot while the server runs.
   * @returns Why it is refused, if it is.
   */
  async backup(id: string, keep: number, auto = false): Promise<string | undefined> {
    const place = this.place(id);
    if (!place) return `No world ${id}`;

    const { saveWorld } = this;
    const refused = this.refuseCopy(id, !!saveWorld);
    if (refused) return refused;
    if (!fs.existsSync(path.join(place.dir, "level.dat"))) return `There is nothing to back up in ${id}`;

    const copies = new WorldBackups(place.parent);
    const copy = (signal?: AbortSignal) => copies.create(place.folder, { auto, signal });
    const running = this.runningWorld() === id;
    try {
      await this.hold(id, async () => {
        await (running && saveWorld ? saveWorld(copy) : copy());
        // Once the server saves again: deleting a big copy takes a while
        await copies.prune(place.folder, keep, auto);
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
  async backupStopped(id: string, keep: number) {
    const dropped = this.busy.get(id);
    if (dropped) await Promise.allSettled([dropped]);
    return this.backup(id, keep);
  }

  /**
   * Replace a world by one of its backups, the current one goes to the trash.
   * @returns Where it was moved, or the reason it cannot be restored.
   */
  async restore(id: string, backupId: string): Promise<{ movedTo?: string } | string> {
    const place = this.place(id);
    if (!place) return `No world ${id}`;

    const refused = this.refuseCopy(id);
    if (refused) return refused;
    if (!this.backups(id).some((backup) => backup.id === backupId)) return `There is no backup ${backupId} of ${id}`;

    return this.hold(id, async () => {
      // Copied first, so a failed copy leaves the world as it is
      const ready = path.join(place.parent, `.restoring-${place.folder}`);
      await new WorldBackups(place.parent).extract(place.folder, backupId, ready);
      const movedTo = this.moveToTrash(place);
      await fs.promises.rename(ready, place.dir);
      return { movedTo };
    });
  }

  /**
   * The size of a world on the disk, in bytes.
   */
  size(id: string): number {
    const measure = (target: string): number => {
      const stat = fs.statSync(target);
      if (!stat.isDirectory()) return stat.size;
      return fs.readdirSync(target).reduce((sum, name) => sum + measure(path.join(target, name)), 0);
    };

    const place = this.place(id);
    return place && fs.existsSync(place.dir) ? measure(place.dir) : 0;
  }
}

export { WorldService, World };
