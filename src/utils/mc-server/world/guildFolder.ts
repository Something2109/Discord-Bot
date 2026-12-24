import fs from "node:fs";
import path from "node:path";
import { isGuildId } from "./worldId";

const LIST_FILES = ["whitelist.json", "ops.json", "banned-players.json", "banned-ips.json", "usercache.json"] as const;
const JAR_FOLDERS = ["plugins", "mods", "config"] as const;

/** What the server and the bot keep in a guild folder beside its worlds. */
export const SERVER_FILES = [
  "server.properties",
  "eula.txt",
  ...LIST_FILES,
  ...JAR_FOLDERS,
  "logs",
  "crash-reports",
  "libraries",
  "versions",
  "cache",
  ".backups",
  ".trash",
] as const;

/** True for a name a world folder in a guild folder must not have, whatever its case, as on Windows. */
export const isServerFile = (name: string): boolean =>
  SERVER_FILES.some((file) => file.toLowerCase() === name.toLowerCase());

export type GuildFolderSource = { serverDir: string; customJar: boolean; copyLists: boolean };

/**
 * Makes the server folder of a guild, starting it from the files of the shared server folder.
 * A file already there is the guild's own and is never replaced.
 */
export function prepareGuildFolder(root: string, guildId: string, from: GuildFolderSource): void {
  // The id becomes a path, so anything else could reach outside the root
  if (!isGuildId(guildId)) throw new Error(`"${guildId}" is not a guild id`);
  const target = path.join(root, guildId);
  fs.mkdirSync(target, { recursive: true });

  const names = [
    "server.properties",
    ...(from.copyLists ? LIST_FILES : []),
    ...(from.customJar ? JAR_FOLDERS : []),
  ];
  for (const name of names) {
    const source = path.join(from.serverDir, name);
    const destination = path.join(target, name);
    if (fs.existsSync(destination) || !fs.existsSync(source)) continue;
    fs.cpSync(source, destination, { recursive: true });
  }
}
