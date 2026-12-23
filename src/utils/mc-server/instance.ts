import { Client } from "discord.js";
import { config } from "../Config";
import { Database } from "../database/Database";
import ConsoleLineInterface from "../logging/Console";
import { Logger } from "../Logger";
import { Updater } from "../Updater";
import { AutoBackup } from "./AutoBackup";
import { ChatBridge } from "./ChatBridge";
import { Server } from "./Server";
import { Whitelist } from "./Whitelist";
import { WorldService } from "./world/WorldService";

/**
 * The Minecraft server, shared by all the guilds.
 */
const server = new Server();

/** Who may join the server, shared by all the guilds too. */
const whitelist = new Whitelist(server);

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
  () => server.leftRunning(),
  server.whileSaved
);
server.blocked = (world) => (worlds.isBusy(world) ? `the world ${world} is being copied` : undefined);

const logger = new Logger("MCS");
/** How many of the backups made while the server runs are kept of each world. */
const AUTO_KEPT = 3;

function backupFailed(world: string, error: unknown) {
  logger.error(error, `Cannot back up the world ${world}`);
  serverUpdater.send({ description: `Cannot back up the world ${world}, see the log of the bot` });
}

/** Back up the world the server just saved. */
async function backupStopped(world: string) {
  const keep = Number(config.get("mc.backups"));
  if (!keep) return;

  try {
    const refused = await worlds.backupStopped(world, keep);
    if (refused) logger.warn(refused);
    else serverUpdater.send({ description: `Backed up the world ${world}` });
  } catch (error) {
    backupFailed(world, error);
  }
}
let stopBackup: Promise<void> | undefined;
server.onStopped = (world) => (stopBackup = backupStopped(world));

/** Back up the running world, for when the server crashes. */
async function backupRunning() {
  const { world } = server;
  try {
    const refused = await worlds.backup(world, AUTO_KEPT, true);
    if (!refused) {
      logger.log(`Backed up the running world ${world}`);
      return true;
    }
    logger.warn(refused);
    // Else it stopped, which makes its own backup
    if (server.online) serverUpdater.send({ description: `Cannot back up the world ${world}: ${refused}` });
  } catch (error) {
    backupFailed(world, error);
  }
  return false;
}
const autoBackup = new AutoBackup({
  online: () => server.online,
  players: () => server.playerList.length,
  // Without backups kept, they are only made by hand
  interval: () => (Number(config.get("mc.backups")) ? Number(config.get("mc.backup_interval")) : 0),
  run: backupRunning,
});
setInterval(() => void autoBackup.tick(), 60000).unref();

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
server.onChat = (event) => {
  if (event.type === "join") autoBackup.played();
  chatBridge.fromGame(event);
};

/** Let the chat reach Discord, once the bot is logged in. */
function connectChat(client: Client) {
  discord = client;
}

// Save the world, then finish its backup, before the bot exits
ConsoleLineInterface.onExit(async () => {
  await server.shutdown();
  await chatBridge.flush();
  await stopBackup;
  await worlds.settled();
});

export { chatBridge, connectChat, server, serverUpdater, whitelist, worlds };
