import fs from "node:fs";
import path from "node:path";
import { WorldRecord, WorldRepository } from "./WorldRepository";

/**
 * ready: a world folder with a level.dat.
 * new: an empty folder, the server generates the world on its first start.
 * missing: saved information whose folder is gone.
 */
type WorldStatus = "ready" | "new" | "missing";

interface World extends WorldRecord {
  status: WorldStatus;
  /** When the world was last saved by the server. */
  modified?: Date;
  /** True if the server runs this world now. */
  running: boolean;
}

type Choice = { name: string; value: string };

const TRASH = ".trash";

/**
 * Manages the Minecraft worlds. The folders in the world directory are the
 * source of truth for which worlds exist, the repository adds their names,
 * descriptions and the guilds allowed to start them.
 * Every command goes through here, never to the disk or the database directly.
 */
class WorldService {
  /**
   * @param root The folder holding the world folders.
   * @param repository Where the world information is saved.
   * @param runningWorld The folder of the world the server runs, if any.
   */
  constructor(
    private readonly root: string,
    private readonly repository: WorldRepository,
    private readonly runningWorld: () => string | undefined = () => undefined
  ) {}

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

    const source = path.join(this.root, folder);
    let movedTo: string | undefined;
    if (fs.existsSync(source)) {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      movedTo = path.join(this.root, TRASH, `${folder}-${stamp}`);
      fs.mkdirSync(path.dirname(movedTo), { recursive: true });
      fs.renameSync(source, movedTo);
    } else if (!this.repository.get(folder)) {
      return `No world in the folder ${folder}`;
    }

    this.repository.remove(folder);
    return { movedTo };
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

export { WorldService, World, WorldStatus };
