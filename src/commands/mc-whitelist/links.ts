import { userMention } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import type { MinecraftLink } from "../../utils/database/MinecraftLinks";
import { nameStyle } from "./_group";
import { links } from "./_links";

/** Fits a field of Discord, of 1024 characters. */
const SHOWN = 15;

export default defineCommand({
  name: "links",
  description: "Show which player each user is, and the requests waiting",
  guild: true,
  run(context) {
    const show = nameStyle(context) ?? ((name: string) => name);
    const text = (list: MinecraftLink[]) => {
      const lines = list.slice(0, SHOWN).map(({ player, userId }) => `${show(player)}: ${userMention(userId)}`);
      return [...lines, ...(list.length > SHOWN ? [`and ${list.length - SHOWN} more`] : [])].join("\n");
    };
    const linked = links().list(context.guildId);
    const asked = links().list(context.guildId, false);
    if (linked.length + asked.length === 0) return "Nobody is linked to a player yet, ask with /mc-whitelist request";
    return {
      description: "The players of the users of this server:",
      fields: [
        { name: `Linked (${linked.length})`, value: text(linked) || "Nobody" },
        ...(asked.length ? [{ name: `Waiting (${asked.length})`, value: text(asked) }] : []),
      ],
    };
  },
});
