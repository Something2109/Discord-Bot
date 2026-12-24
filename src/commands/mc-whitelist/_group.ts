import { escapeMarkdown } from "discord.js";
import { AutocompleteQuery, Choice, Context, defineGroup } from "../../utils/command/Command";
import { server, whitelist } from "../../utils/mc-server/instance";
import { parseWorldId } from "../../utils/mc-server/world/worldId";

export default defineGroup({
  description: "Manage who can join the Minecraft server",
  title: "Minecraft Whitelist",
});

export { whitelist };

/** How to write a player name, which may have several _, where the command is used. */
export function nameStyle({ source }: Pick<Context, "source">) {
  return source === "discord" ? escapeMarkdown : undefined;
}

/** The guild whose list is meant: the one asked for, or on the console the one of the world of the server. */
export function listGuild({ source, guildId }: Pick<Context, "source" | "guildId">) {
  return source === "cli" ? parseWorldId(server.world).guildId : guildId;
}

/** The players in the whitelist containing what is typed. */
export function suggestPlayers(query: AutocompleteQuery): Choice[] {
  return whitelist
    .info(listGuild(query) ?? "")
    .players.filter((name) => name.toLowerCase().includes(query.typed.toLowerCase()))
    .map((name) => ({ name, value: name }));
}
