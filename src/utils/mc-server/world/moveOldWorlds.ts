import fs from "node:fs";
import path from "node:path";
import type { LegacyWorld } from "../../database/LegacyWorlds";
import type { Logger } from "../../Logger";
import { prepareGuildFolder } from "./guildFolder";
import { WORLD_FILE, WorldMeta, writeWorldFile } from "./WorldFile";
import { isGuildId, worldId } from "./worldId";

const BACKUPS = ".backups";

export type OldWorlds = {
  worlds: LegacyWorld[];
  version?: string;
  lastFolder?: string;
  serverDir: string;
  customJar: boolean;
};

type MoveLogger = Pick<Logger, "log" | "warn" | "error">;
type Entry = Pick<LegacyWorld, "folder" | "guilds"> & Partial<Pick<LegacyWorld, "name" | "description">>;

const isDirectory = (target: string): boolean => fs.statSync(target, { throwIfNoEntry: false })?.isDirectory() ?? false;

const guildOf = (world: Pick<LegacyWorld, "guilds">): string | undefined =>
  world.guilds.length === 1 && isGuildId(world.guilds[0]) ? world.guilds[0] : undefined;

const moveBackups = (from: string, to: string): void => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(from, to);
};

/** The folders at the root holding a world that the old tables do not know. */
const unknownWorlds = (root: string, known: Set<string>): Entry[] => {
  if (!isDirectory(root)) return [];
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !known.has(entry.name))
    .filter((entry) => fs.existsSync(path.join(root, entry.name, "level.dat")))
    .map((entry) => ({ folder: entry.name, guilds: [] }));
};

/**
 * Puts the worlds of the old layout, at the root with their owners in the database, into the folders of their guild.
 * It never deletes or replaces anything, so running it again, or after a crash, only finishes what is left.
 */
export function moveOldWorlds(root: string, old: OldWorlds, logger: MoveLogger): { lastWorld?: string } {
  // Read from the disk, so a run after a crash or a second run still gives the place the world has now
  const result = (): { lastWorld?: string } => {
    const folder = old.lastFolder;
    if (folder === undefined) return {};
    const record = old.worlds.find((world) => world.folder === folder);
    const guildId = record && guildOf(record);
    const moved = guildId !== undefined && isDirectory(path.join(root, guildId, folder));
    return { lastWorld: moved ? worldId(guildId, folder) : folder };
  };

  const known = new Set(old.worlds.map((world) => world.folder));
  const entries: Entry[] = [...old.worlds, ...unknownWorlds(root, known)];

  for (const entry of entries) {
    const { folder } = entry;
    // A name with a separator would reach outside the root
    if (path.basename(folder) !== folder || [".", "..", BACKUPS].includes(folder)) continue;
    const source = path.join(root, folder);
    const guildId = guildOf(entry);
    const target = guildId === undefined ? undefined : path.join(root, guildId, folder);
    const backups = path.join(root, BACKUPS, folder);
    const backupsTarget = guildId === undefined ? undefined : path.join(root, guildId, BACKUPS, folder);

    if (!isDirectory(source)) {
      // Gone from the root means moved before; a crash between the two renames left only its backups behind
      if (!target || !backupsTarget || !isDirectory(target)) continue;
      if (!fs.existsSync(backups) || fs.existsSync(backupsTarget)) continue;
      try {
        moveBackups(backups, backupsTarget);
        logger.log(`Moved the backups of the world "${folder}" into the folder of the guild ${guildId}`);
      } catch (error) {
        logger.error(error, `Cannot move the backups of the world "${folder}"; they and the worlds after it stay `
          + "where they are");
        return result();
      }
      continue;
    }
    // A guild folder is never a world, even if an old record has its name
    if (isGuildId(folder) && !fs.existsSync(path.join(source, "level.dat"))) continue;

    let worldMoved = false;
    try {
      const hasBackups = fs.existsSync(backups);
      // Checked before anything changes, so a world is never left half moved
      if (target && fs.existsSync(target)) throw new Error(`${target} already exists`);
      if (backupsTarget && hasBackups && fs.existsSync(backupsTarget)) {
        throw new Error(`${backupsTarget} already exists`);
      }

      if (!fs.existsSync(path.join(source, WORLD_FILE))) {
        const meta: WorldMeta = {};
        if (entry.name !== undefined) meta.name = entry.name;
        if (entry.description !== undefined) meta.description = entry.description;
        if (!old.customJar && old.version) meta.version = old.version;
        writeWorldFile(source, meta);
      }

      if (!guildId || !target || !backupsTarget) {
        logger.warn(`The world "${folder}" is not in a guild: use world move to give it one`);
        continue;
      }

      prepareGuildFolder(root, guildId, { serverDir: old.serverDir, customJar: old.customJar, copyLists: true });
      fs.renameSync(source, target);
      worldMoved = true;
      if (hasBackups) moveBackups(backups, backupsTarget);
      logger.log(`Moved the world "${folder}" into the folder of the guild ${guildId}`);
    } catch (error) {
      const stayed = worldMoved
        ? "the world moved, but its backups and the worlds after it stay where they are"
        : "it and the worlds after it stay where they are";
      logger.error(error, `Cannot move the world "${folder}"; ${stayed}`);
      return result();
    }
  }
  return result();
}
