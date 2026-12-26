import { PermissionFlagsBits, userMention } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { links } from "./_links";

export default defineCommand<{ user?: string }>({
  name: "unlink",
  description: "Remove the link between a user and their player, yours if empty. The whitelist stays the same",
  options: [{ name: "user", description: "Someone else, with Manage Server", type: "user" }],
  guild: true,
  surfaces: ["discord"],
  run({ guildId, options, interaction }) {
    const { user, memberPermissions } = interaction!;
    const userId = options.user ?? user.id;
    if (userId !== user.id && !memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      return "Only Manage Server can remove the link of someone else";
    }
    return links().remove(guildId, userId)
      ? `${userMention(userId)} is no longer linked to a player. The whitelist did not change`
      : `${userMention(userId)} is not linked to a player`;
  },
});
