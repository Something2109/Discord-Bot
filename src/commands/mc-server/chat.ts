import { PermissionFlagsBits } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";

export default defineCommand<{ enabled: boolean }>({
  name: "chat",
  description: "Share the chat of the game with this channel",
  options: [
    {
      name: "enabled",
      description: "True to share it with this channel, false to stop sharing it",
      type: "boolean",
      required: true,
    },
  ],
  guild: true,
  surfaces: ["discord"],
  permission: "ManageGuild",
  run({ guildId, options, interaction }) {
    const links = Database.chatLinks;
    if (!options.enabled) {
      return links.remove(guildId)
        ? "The chat of the game is no longer shared with this server"
        : "No channel shares the chat of the game";
    }

    const send = interaction!.channel?.isThread()
      ? PermissionFlagsBits.SendMessagesInThreads
      : PermissionFlagsBits.SendMessages;
    if (!interaction!.appPermissions.has([PermissionFlagsBits.ViewChannel, send])) {
      return "The bot cannot send messages in this channel, let it see the channel and send messages first";
    }

    links.set(guildId, interaction!.channelId);
    return (
      "This channel now shares the chat of the game, while the Minecraft server runs a world of this server. " +
      "Everyone who can write here can talk to the players."
    );
  },
});
