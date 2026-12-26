import { escapeMarkdown, userMention } from "discord.js";
import { Database } from "../database/Database";

/**
 * How to write the players of a guild: on Discord, with the user each one is linked to.
 * @param markdown True if it is shown on Discord.
 */
export function linkedNames(guildId: string, markdown: boolean): (player: string) => string {
  if (!markdown) return (player) => player;
  const users = new Map(
    Database.minecraftLinks.list(guildId).map(({ player, userId }) => [player.toLowerCase(), userId])
  );
  return (player) => {
    const user = users.get(player.toLowerCase());
    return escapeMarkdown(player) + (user ? ` (${userMention(user)})` : "");
  };
}
