import { Client } from "discord.js";
import { config } from "../Config";
import { Database } from "../database/Database";
import ConsoleLineInterface from "../logging/Console";
import { Updater } from "../Updater";
import { ChatBridge } from "./ChatBridge";
import { Server } from "./Server";
import { ServerBackups } from "./ServerBackups";
import { ServerPanel } from "./ServerPanel";
import { Whitelist } from "./Whitelist";
import { WorldService } from "./world/WorldService";

/** The title of the updates and panels of the server. */
const PANEL_TITLE = "Minecraft Server";

/**
 * The Minecraft server, shared by all the guilds.
 */
const server = new Server();

/** Who may join the server, shared by all the guilds too. */
const whitelist = new Whitelist(server);

/**
 * Where the server sends its updates, the channel that last started or stopped it.
 */
const serverUpdater = new Updater(PANEL_TITLE);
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

/** The panels of the server on Discord, kept up to date. */
const serverPanel = new ServerPanel(server, worlds, PANEL_TITLE);

const backups = new ServerBackups(server, worlds, config, (description) => serverUpdater.send({ description }));
setInterval(() => void backups.tick(), 60000).unref();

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
server.on("game", (event) => chatBridge.fromGame(event));

/** Let the chat reach Discord, once the bot is logged in. */
function connectChat(client: Client) {
  discord = client;
}

// Save the world, then finish its backup and show it stopped, before the bot exits
ConsoleLineInterface.onExit(async () => {
  await server.shutdown();
  await chatBridge.flush();
  await backups.settled();
  await serverPanel.settled();
  await worlds.settled();
});

export { PANEL_TITLE, chatBridge, connectChat, server, serverPanel, serverUpdater, whitelist, worlds };
