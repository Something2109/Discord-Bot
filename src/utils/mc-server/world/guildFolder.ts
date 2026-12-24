import fs from "node:fs";
import path from "node:path";
import { isGuildId } from "./worldId";

const LIST_FILES = ["whitelist.json", "ops.json", "banned-players.json", "banned-ips.json", "usercache.json"];
const JAR_FOLDERS = ["plugins", "mods", "config"];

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
