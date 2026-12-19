import { SendableChannels } from "discord.js";
import {
  Context,
  Reply,
  Result,
  defineGroup,
} from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { Server, ServerStatus } from "../../utils/mc-server/Server";
import { Updater } from "../../utils/Updater";

export default defineGroup({
  description: "Control the Minecraft server",
  title: "Minecraft Server",
});

/**
 * The Minecraft server, shared by all the guilds.
 */
export const server = new Server();
const updater = new Updater("Minecraft Server");
server.updater = updater;

/**
 * On Discord, refuse the command if the server runs a world of another guild,
 * else send the server updates to the channel of the command.
 */
export async function checkGuild(context: Context): Promise<Result | void> {
  const interaction = context.interaction;
  if (!interaction) return;

  const worlds = Database.get(context.guildId)?.worlds;
  const status = await server.status();
  if (status !== ServerStatus.Offline && !worlds?.get(server.world)) {
    return "Server is running in another guild.";
  }

  updater.channel = interaction.channel as SendableChannels;
}

/**
 * A reply with the world and the address of the server.
 */
export async function serverReply(
  description: string,
  context: Context
): Promise<Reply> {
  // Discord shows the name the guild gave the world, the console its folder
  const world =
    context.source === "discord"
      ? Database.get(context.guildId)?.worlds.get(server.world)?.name
      : server.world;
  const host =
    (await server.host()) ??
    "Ngrok is not running or being used by other application.";

  return {
    description,
    fields: [
      { name: "World", value: world ?? "No world is available now" },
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
