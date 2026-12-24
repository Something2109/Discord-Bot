import { SendableChannels } from "discord.js";
import { Context, Result } from "../command/Command";
import { ServerStatus } from "./Server";
import { server, serverUpdater, worlds } from "./instance";
import { parseWorldId } from "./world/worldId";

/**
 * On Discord, refuse the command if the server runs a world of another guild.
 */
export async function checkGuild(context: Context): Promise<Result | void> {
  if (!context.interaction) return;

  const status = await server.status();
  if (
    status !== ServerStatus.Offline &&
    !worlds.canUse(context.guildId, server.world)
  ) {
    return "Server is running in another guild.";
  }
}

/**
 * Refuse a change of the whitelist of a guild unless the server runs one of its worlds:
 * the server only changes the list of the folder it runs in. The console changes that one.
 */
export async function checkWhitelistGuild(context: Context): Promise<Result | void> {
  if (context.source === "cli") return;
  if (context.source === "web" && !context.guildId) return "Choose a server first";

  if ((await server.status()) === ServerStatus.Offline) return "Server is not running";
  if (parseWorldId(server.world).guildId !== context.guildId) return "The server runs a world of another server";
}

/** Send the server updates to the channel of the command, for those that start or stop it. */
export function sendUpdatesHere({ interaction }: Context) {
  if (interaction) serverUpdater.channel = interaction.channel as SendableChannels;
}
