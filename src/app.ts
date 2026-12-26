require("dotenv").config();
import path from "node:path";
import { GatewayIntentBits } from "discord.js";
import { CommandRegistry } from "./utils/command/Registry";
import { CommandRules } from "./utils/command/Rules";
import { Database } from "./utils/database/Database";
import ConsoleLineInterface from "./utils/logging/Console";
import { startBackupMirror } from "./utils/backups";
import { CustomClient } from "./utils/Client";
import { config } from "./utils/Config";
import { ConsoleClient } from "./utils/ConsoleClient";
import { Logger } from "./utils/Logger";
import { moveOldWorldsOnce } from "./utils/mc-server/instance";
import { MusicManager } from "./utils/music/MusicManager";
import { warmUpSoundcloud } from "./utils/music/sources/SoundcloudSource";
import { startWebPanel } from "./utils/web";

const processLogger = new Logger("PRC");

// A promise rejected with nobody to catch it: log it and keep running
process.on("unhandledRejection", (reason) => {
  processLogger.error(reason, "Unhandled promise rejection");
});

// The state of the bot is unknown after this: log it and stop
process.on("uncaughtException", (error) => {
  processLogger.error(error, "Uncaught exception, stopping the bot");
  ConsoleLineInterface.exit(1);
});

// Ctrl+C or a stop from the system: exit cleanly, stopping the Minecraft server
process.on("SIGINT", () => ConsoleLineInterface.exit());
process.on("SIGTERM", () => ConsoleLineInterface.exit());

// Stop on a missing setting now, rather than when it is used
const settings = config.check();
if (settings.errors.length > 0) {
  process.stderr.write(`${[...settings.errors, "Fix the settings in .env, see .env.example"].join("\n")}\n`);
  process.exit(1);
}
settings.warnings.forEach((warning) => processLogger.warn(warning));
config.store = Database.settings;
CommandRules.store = Database.commandRules;
Database.backups.schedule();
moveOldWorldsOnce();
startBackupMirror();
MusicManager.keep(Database.savedQueues);
MusicManager.history = Database.songPlays;
MusicManager.autoplay = Database.autoplay;
ConsoleLineInterface.onExit(async () => MusicManager.save());

CommandRegistry.use(path.join(__dirname, "commands"));

// The rules of the commands removed since the last start, kept if some
// commands could not be loaded
const stale = CommandRegistry.loadedAll ? CommandRules.store.removeExcept(CommandRegistry.codes()) : [];
for (const rule of stale) {
  processLogger.log(`Removed the rule of ${rule.code} in the guild ${rule.guildId}, the command is gone`);
}

// Create a new client instance
const client = new CustomClient({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
  ],
});

client.initiateEvent();
startWebPanel(client);
void warmUpSoundcloud();

const console = new ConsoleClient(client);
ConsoleLineInterface.addCommandListener(console.execute.bind(console));

// Log in to Discord with your client's token
client.login(String(config.get("token"))).catch((error) => {
  client.logger.error(error, "Cannot log in to Discord");
  ConsoleLineInterface.exit(1);
});

client
  .existingGuildCheck()
  .then((guildIds) => {
    for (const guildId of guildIds) {
      CommandRegistry.updateCommands(guildId);
    }
  })
  .catch((error) => client.logger.error(error, "Cannot check the guilds"));
