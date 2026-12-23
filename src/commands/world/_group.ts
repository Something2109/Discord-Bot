import { Client, PermissionFlagsBits } from "discord.js";
import {
  AutocompleteQuery,
  Context,
  defineGroup,
} from "../../utils/command/Command";
import { worlds } from "../../utils/mc-server/instance";
import { Backup } from "../../utils/mc-server/world/WorldBackups";
import { World } from "../../utils/mc-server/world/WorldService";

export default defineGroup({
  description: "Manage the Minecraft worlds",
  title: "Minecraft Worlds",
});

export { worlds };

/**
 * True if the user can manage the worlds: on the console and web panel always,
 * on Discord with the Manage Server permission.
 */
export function isManager(context: Context) {
  return (
    context.source !== "discord" ||
    !!context.interaction?.memberPermissions?.has(PermissionFlagsBits.ManageGuild)
  );
}

/**
 * The worlds a command may act on: all of them from the console,
 * only those of the guild on Discord.
 */
export function guildScope(context: Context | AutocompleteQuery) {
  return context.source === "discord" ? context.guildId ?? "" : undefined;
}

/**
 * Suggest the worlds of the guild on Discord, all of them on the console.
 */
export const suggestGuildWorlds = (query: AutocompleteQuery) =>
  worlds.suggest(query.typed, guildScope(query));

export function guildName(client: Client, guildId: string) {
  return client.guilds.cache.get(guildId)?.name ?? guildId;
}

export function statusText(world: World) {
  switch (world.status) {
    case "ready":
      return `last saved ${world.modified?.toLocaleString() ?? "unknown"}`;
    case "new":
      return "new, generated on the first start";
    case "missing":
      return "folder missing";
  }
}

export function backupText({ time, auto }: Backup) {
  return time.toLocaleString() + (auto ? " (automatic)" : "");
}

export function sizeText(bytes: number) {
  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
