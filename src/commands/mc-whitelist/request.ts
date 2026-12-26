import { escapeMarkdown, userMention } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { isPlayerName, NOT_A_NAME } from "../../utils/mc-server/Whitelist";
import { links, takenBy } from "./_links";

export default defineCommand<{ name: string }>({
  name: "request",
  description: "Ask to join the Minecraft server, and link your player to your Discord account",
  options: [{ name: "name", description: "Your name in Minecraft", required: true }],
  guild: true,
  surfaces: ["discord"],
  run({ guildId, options, interaction }) {
    const player = options.name.trim();
    if (!isPlayerName(player)) return NOT_A_NAME;
    const userId = interaction!.user.id;
    const taken = takenBy(guildId, { userId, player });
    if (taken) return taken;

    const linked = links().playerOf(guildId, userId);
    links().ask(guildId, { userId, player });
    const now = linked ? `\nLinked now to ${escapeMarkdown(linked)}.` : "";
    return {
      description:
        `${userMention(userId)} asks to join the Minecraft server as **${escapeMarkdown(player)}**.${now}\n` +
        "Someone with Manage Server has to approve it.",
      buttons: [
        { label: "✅ Approve", command: `mc-whitelist approve ${userId} ${player}`, style: "success" },
        { label: "Refuse", command: `mc-whitelist refuse ${userId} ${player}`, style: "danger" },
      ],
    };
  },
});
