import { SendableChannels } from "discord.js";
import { Context, Result } from "../command/Command";
import { ServerStatus } from "./Server";
import { server, serverUpdater, worlds } from "./instance";

/**
 * On Discord, refuse the command if the server runs a world of another guild,
 * else send the server updates to the channel of the command.
 */
export async function checkGuild(context: Context): Promise<Result | void> {
  const interaction = context.interaction;
  if (!interaction) return;

  const status = await server.status();
  if (
    status !== ServerStatus.Offline &&
    !worlds.canUse(context.guildId, server.world)
  ) {
    return "Server is running in another guild.";
  }

  serverUpdater.channel = interaction.channel as SendableChannels;
}
