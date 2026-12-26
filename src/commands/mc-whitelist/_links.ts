import { escapeMarkdown, userMention } from "discord.js";
import type { GuildContext, OptionSpec } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import type { MinecraftLink } from "../../utils/database/MinecraftLinks";

/** A request, as its buttons name it: the user may have asked for another player since. */
export type RequestOptions = { user: string; name: string };

export const requestOptions: OptionSpec[] = [
  { name: "user", description: "Who asked", type: "user", required: true },
  { name: "name", description: "The name they asked for", required: true },
];

export const links = () => Database.minecraftLinks;

export const linkOf = ({ user, name }: RequestOptions): MinecraftLink => ({ userId: user, player: name });

/** Why the player cannot be linked to the user, if another one has it. */
export function takenBy(guildId: string, { userId, player }: MinecraftLink) {
  const owner = links().userOf(guildId, player);
  if (owner && owner !== userId) return `${escapeMarkdown(player)} is already linked to ${userMention(owner)}`;
}

/** Refuses a request already answered or replaced, telling only who clicked. */
export async function checkRequest({ guildId, options }: GuildContext<RequestOptions>) {
  if (!links().isAsked(guildId, linkOf(options))) {
    return "This request was already answered, or replaced by another one";
  }
}
