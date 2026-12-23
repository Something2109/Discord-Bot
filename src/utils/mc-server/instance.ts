import { Client } from "discord.js";
import { config } from "../Config";
import { Database } from "../database/Database";
import ConsoleLineInterface from "../logging/Console";
import { Logger } from "../Logger";
import { Updater } from "../Updater";
import { ChatBridge } from "./ChatBridge";
import { Server } from "./Server";
import { WorldService } from "./world/WorldService";

/**
 * The Minecraft server, shared by all the guilds.
 */
const server = new Server();

/**
 * Where the server sends its updates, the channel of the last command.
 */
const serverUpdater = new Updater("Minecraft Server");
server.updater = serverUpdater;
/**
 * The worlds of the server, with their information saved in the database.
 */
const worlds = new WorldService(
  server.worldPath,
  Database.worlds,
  () => server.runningWorld,
  () => server.leftRunning()
);
server.blocked = (world) => (worlds.isBusy(world) ? `the world ${world} is being copied` : undefined);

const logger = new Logger("MCS");

/** Back up the world the server just saved. */
async function backupStopped(world: string) {
  const keep = Number(config.get("mc.backups"));
  if (!keep) return;

  try {
    const refused = await worlds.backup(world, keep);
    if (refused) logger.warn(refused);
    else serverUpdater.send({ description: `Backed up the world ${world}` });
  } catch (error) {
    logger.error(error, `Cannot back up the world ${world}`);
    serverUpdater.send({ description: `Cannot back up the world ${world}, see the log of the bot` });
  }
}
server.onStopped = backupStopped;

let discord: Client | undefined;

/**
 * The chat of the game, shared with the linked channels.
 */
const chatBridge = new ChatBridge({
  links: Database.chatLinks,
  server,
  canUse: (guildId, world) => worlds.canUse(guildId, world),
  async send(channelId, content) {
    const channel = await discord?.channels.fetch(channelId);
    if (!channel?.isSendable()) throw new Error("the bot cannot send messages there");
    await channel.send({ content, allowedMentions: { parse: [] } });
  },
  updatesChannel: () => serverUpdater.channelId,
});
server.onChat = (event) => chatBridge.fromGame(event);

/** Let the chat reach Discord, once the bot is logged in. */
function connectChat(client: Client) {
  discord = client;
}

// Save the world, then finish its backup, before the bot exits
ConsoleLineInterface.onExit(async () => {
  await server.shutdown();
  await chatBridge.flush();
  await worlds.settled();
});

export { chatBridge, connectChat, server, serverUpdater, worlds };
