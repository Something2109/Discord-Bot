import { Client } from "discord.js";
import { config } from "../Config";
import { Database } from "../database/Database";
import ConsoleLineInterface from "../logging/Console";
import { Logger } from "../Logger";
import { Updater } from "../Updater";
import { ChatBridge } from "./ChatBridge";
import { guildUpdates } from "./guildUpdates";
import { PlayTimes } from "./PlayTimes";
import { Server } from "./Server";
import { ServerBackups } from "./ServerBackups";
import { ServerConfig } from "./ServerConfig";
import { ServerPanel } from "./ServerPanel";
import { Whitelist } from "./Whitelist";
import { prepareGuildFolder } from "./world/guildFolder";
import { moveOldWorlds } from "./world/moveOldWorlds";
import { parseWorldId } from "./world/worldId";
import { WorldService } from "./world/WorldService";

/** The title of the updates and panels of the server. */
const PANEL_TITLE = "Minecraft Server";

/**
 * The Minecraft server, shared by all the guilds.
 */
const serverConfig = new ServerConfig();
const server = new Server(serverConfig);

/** Who may join the server, shared by all the guilds too. */
const whitelist = new Whitelist(server);

/**
 * Where the server sends its updates, the channel that last started or stopped it.
 */
const serverUpdater = new Updater(PANEL_TITLE);
const updates = guildUpdates(serverUpdater, (guildId) => worlds.canUse(guildId, server.world));
server.updater = updates;
const moveLogger = new Logger("MCW");

/**
 * Puts the worlds of the old layout into the folders of their guild, then picks the world to start.
 * Called by the bot once its settings are checked, never on import: tests load this module too.
 */
function moveOldWorldsOnce(): void {
  let lastWorld: string | undefined;
  try {
    // A server left running may still write in the old worlds
    if (server.leftRunning()) {
      moveLogger.warn(
        "A server of the last run is still running: the old worlds move at the next start of the bot once it is stopped"
      );
    } else {
      ({ lastWorld } = moveOldWorlds(
        server.worldPath,
        {
          worlds: Database.legacyWorlds.all(),
          version: server.jar.legacyVersion(),
          lastFolder: serverConfig.oldProperty("level-name"),
          serverDir: serverConfig.Directory,
          customJar: server.jar.isCustom,
        },
        moveLogger
      ));
    }
  } catch (error) {
    // The bot still runs the worlds already in the folders of their guild
    moveLogger.error(error, "Cannot move the old worlds into the folders of their guild, they stay where they are");
  }
  let remembered: string | undefined;
  try {
    remembered = Database.lastWorlds.get("");
  } catch (error) {
    // Starting with the world of the move, or none, beats not starting the bot
    moveLogger.error(error, "Cannot read the last world of the bot");
  }
  server.world = remembered ?? lastWorld ?? "";
  if (remembered !== undefined || !lastWorld) return;
  try {
    // The console and the version commands default to the remembered world, not the one of the server
    server.remember?.(lastWorld);
  } catch (error) {
    moveLogger.error(error, "Cannot remember the world of the move as the last world");
  }
}

server.remember = (id) => {
  Database.lastWorlds.set("", id);
  const { guildId } = parseWorldId(id);
  if (guildId) Database.lastWorlds.set(guildId, id);
};

/**
 * The worlds of the server, in the folders of the guilds.
 */
const worlds = new WorldService(
  server.worldPath,
  () => server.runningWorld,
  () => server.leftRunning(),
  server.whileSaved,
  (guildId) =>
    prepareGuildFolder(server.worldPath, guildId, {
      serverDir: serverConfig.Directory,
      customJar: server.jar.isCustom,
      copyLists: false,
    })
);
server.worldVersion = {
  get: (id) => ({ version: worlds.get(id)?.version, error: worlds.fileError(id) }),
  set: (id, version) => worlds.setVersion(id, version),
};
server.blocked = (world) => (worlds.isBusy(world) ? `the world ${world} is being copied` : undefined);

/** The panels of the server on Discord, kept up to date. */
const serverPanel = new ServerPanel(server, worlds, PANEL_TITLE);

const backups = new ServerBackups(server, worlds, config, (description) => updates.send({ description }));
setInterval(() => void backups.tick(), 60000).unref();

/** How long the players play in the worlds of each guild. */
const playTimes = new PlayTimes(server, () => Database.playSessions, () => Database.playerDeaths);
setInterval(() => playTimes.update(), 60000).unref();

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

export {
  PANEL_TITLE,
  chatBridge,
  connectChat,
  moveOldWorldsOnce,
  playTimes,
  server,
  serverPanel,
  serverUpdater,
  whitelist,
  worlds,
};
