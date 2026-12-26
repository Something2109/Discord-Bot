import { PermissionFlagsBits } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { SEND_HOUR, dueMonday } from "../../utils/summary/WeeklySummary";
import { dayKey } from "../../utils/words/period";

export default defineCommand({
  name: "on",
  description: "Post the summary of the week in this channel, every Monday",
  guild: true,
  surfaces: ["discord"],
  permission: "ManageGuild",
  run({ guildId, interaction }) {
    const send = interaction!.channel?.isThread()
      ? PermissionFlagsBits.SendMessagesInThreads
      : PermissionFlagsBits.SendMessages;
    const needed = [PermissionFlagsBits.ViewChannel, send, PermissionFlagsBits.EmbedLinks];
    if (!interaction!.appPermissions.has(needed)) {
      return "The bot needs to see this channel, send messages and embed links in it first";
    }

    // The week already due counts as sent, so the first one comes next Monday
    const week = dayKey(dueMonday(new Date()));
    Database.weeklySummaries.set({ guildId, channelId: interaction!.channelId, week });
    return `This channel now gets the summary of the week, every Monday from ${SEND_HOUR}:00`;
  },
});
