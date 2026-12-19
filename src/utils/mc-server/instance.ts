import { Database } from "../database/Database";
import ConsoleLineInterface from "../logging/Console";
import { Updater } from "../Updater";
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
// Save the world before the bot exits
ConsoleLineInterface.onExit(() => server.shutdown());

/**
 * The worlds of the server, with their information saved in the database.
 */
const worlds = new WorldService(
  server.worldPath,
  Database.worlds,
  () => server.runningWorld
);

export { server, serverUpdater, worlds };
