import { SendableChannels } from "discord.js";
import {
  Context,
  Reply,
  Result,
  defineGroup,
} from "../../utils/command/Command";
import { ServerStatus } from "../../utils/mc-server/Server";
import {
  server,
  serverUpdater,
  worlds,
} from "../../utils/mc-server/instance";

export default defineGroup({
  description: "Control the Minecraft server",
  title: "Minecraft Server",
});

export { server, worlds };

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

/**
 * A reply with the world and the address of the server.
 */
export async function serverReply(description: string): Promise<Reply> {
  const world = worlds.get(server.world);
  const host =
    (await server.host()) ??
    "Ngrok is not running or being used by other application.";

  return {
    description,
    fields: [
      { name: "World", value: world?.name ?? "No world is available now" },
      { name: "Host", value: host },
    ],
  };
}

/**
 * A reply with the players in the server.
 */
export function playersReply(description: string): Reply {
  return {
    description,
    fields: server.playerList.map((player) => ({
      name: player.name,
      value: `Time joined: ${player.time.toLocaleString()}`,
    })),
  };
}
