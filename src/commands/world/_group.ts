import { Client } from "discord.js";
import { AutocompleteQuery, Choice, defineGroup } from "../../utils/command/Command";
import { worlds } from "../../utils/mc-server/instance";
import { Backup } from "../../utils/mc-server/world/WorldBackups";
import { World } from "../../utils/mc-server/world/WorldService";
import { guildScope } from "../../utils/mc-server/world/guildScope";
import { isGuildId } from "../../utils/mc-server/world/worldId";

export default defineGroup({
  description: "Manage the Minecraft worlds",
  title: "Minecraft Worlds",
});

export { guildScope, worlds };

/**
 * Suggest the worlds of the guild on Discord, all of them on the console.
 */
export const suggestGuildWorlds = (query: AutocompleteQuery) =>
  worlds.suggest(query.typed, guildScope(query));

/** The guilds of the bot matching what the user typed, valued by their id. */
export function suggestGuilds({ client, typed }: AutocompleteQuery): Choice[] {
  const lower = typed.toLowerCase();
  return [...(client?.guilds.cache.values() ?? [])]
    .filter((guild) => guild.name.toLowerCase().includes(lower) || guild.id.startsWith(typed))
    .map((guild) => ({ name: guild.name, value: guild.id }));
}

/**
 * The id of a guild given by its id or its name.
 * @returns The guild, or why there is none.
 */
export function findGuild(client: Client, given: string): { id: string } | string {
  // An id is taken as it is: the bot may have left the guild, its folder stays
  if (isGuildId(given)) return { id: given };

  const lower = given.toLowerCase();
  const matches = [...client.guilds.cache.values()].filter((guild) => guild.name.toLowerCase() === lower);
  if (matches.length === 1) return { id: matches[0].id };
  if (matches.length > 1) {
    return `More than one server is named "${given}": ${matches.map((guild) => guild.id).join(", ")}`;
  }
  return `No server is named "${given}"`;
}

export function guildName(client: Client, guildId: string) {
  return client.guilds.cache.get(guildId)?.name ?? guildId;
}

/** The guild of a world, for those who see the worlds of every guild. */
export function serverText(client: Client, world: World) {
  return world.guild ? guildName(client, world.guild) : "not in a server, see world move";
}

export function statusText(world: World) {
  switch (world.status) {
    case "ready":
      return `last saved ${world.modified?.toLocaleString() ?? "unknown"}`;
    case "new":
      return "new, generated on the first start";
  }
}

export function versionText(world: World) {
  return world.version ?? "set at its first start";
}

/**
 * Why the file of a world cannot be written now, if it cannot.
 */
export function brokenFile(world: World) {
  // Writing over a broken file would drop what is in it
  const error = worlds.fileError(world.id);
  return error ? `The file of ${world.name} is broken (${error}), fix it first` : undefined;
}

export function backupText({ time, auto }: Backup) {
  return time.toLocaleString() + (auto ? " (automatic)" : "");
}

export function sizeText(bytes: number) {
  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
