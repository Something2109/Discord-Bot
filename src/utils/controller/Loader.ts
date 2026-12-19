import fs from "node:fs";
import path from "node:path";
import { Collection, REST, Routes } from "discord.js";
import { CliController, CliSubcommandController } from "./Console";
import { DiscordController, DiscordSubcommandController } from "./Discord";
import { Logger } from "../Logger";

type Controllers = { discord: DiscordController[]; cli: CliController[] };

/**
 * Load the commands from the command folders
 * and keep them in a Discord list and a CLI list.
 */
class ControllerLoader {
  private static discordCommands?: Collection<string, DiscordController>;
  private static cliCommands?: Collection<string, CliController>;

  private static logger = new Logger("CML");
  private static commandPaths: Set<string> = new Set([
    path.join(__dirname, "default"),
  ]);

  static get discord() {
    if (!this.discordCommands) this.initiate();
    return this.discordCommands!;
  }

  static get cli() {
    if (!this.cliCommands) this.initiate();
    return this.cliCommands!;
  }

  /**
   * Create a new instance of command list and remove the old one if created.
   */
  static initiate() {
    this.logger.log("Initiating commands");

    const discord = new Collection<string, DiscordController>();
    const cli = new Collection<string, CliController>();

    this.commandPaths.forEach((folder) => this.load(folder, discord, cli));

    this.discordCommands = discord;
    this.cliCommands = cli;
  }

  /**
   * Add a command path to the path list.
   * @param folderPath The path to load.
   */
  static use(folderPath: string) {
    this.commandPaths.add(folderPath);
  }

  /**
   * Refresh commands for a specified guild.
   * @param guildId The guild id to refresh.
   */
  static async updateCommands(guildId: string) {
    try {
      const clientId = process.env.CLIENT_ID;
      if (!clientId) {
        throw new Error("The client id is not specified.");
      }

      const body = this.discord.map((command) =>
        command.data(guildId).toJSON()
      );

      const rest = new REST().setToken(process.env.TOKEN!);
      const route = Routes.applicationGuildCommands(clientId, guildId);

      // The put method fully refreshes all commands in the guild
      await rest.put(route, { body });

      this.logger.log(
        `Successfully reloaded application (/) commands to server ${guildId}`
      );
    } catch (error) {
      this.logger.error(error);
    }
  }

  /**
   * Read a command folder. Each file becomes a command,
   * each sub folder becomes a command with subcommands.
   */
  private static load(
    folder: string,
    discord: Collection<string, DiscordController>,
    cli: Collection<string, CliController>
  ) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const entryPath = path.join(folder, entry.name);

      if (entry.isDirectory()) {
        const subcommands = this.readSubcommands(entryPath);

        if (subcommands.discord.length > 0) {
          const group = new DiscordSubcommandController(entry.name, entry.name);
          group.add(...subcommands.discord);
          discord.set(entry.name, group);
        }

        if (subcommands.cli.length > 0) {
          const group = new CliSubcommandController(entry.name, entry.name);
          group.add(...subcommands.cli);
          cli.set(entry.name, group);
        }
      } else if (entry.name.endsWith(".js")) {
        const controllers = this.readFile(entryPath);

        controllers.discord.forEach((c) => discord.set(c.name, c));
        controllers.cli.forEach((c) => cli.set(c.name, c));
      }
    }
  }

  /**
   * Read all the command files in a folder, except the template.
   */
  private static readSubcommands(folder: string): Controllers {
    const result: Controllers = { discord: [], cli: [] };

    fs.readdirSync(folder)
      .filter((file) => file.endsWith(".js") && file !== "template.js")
      .forEach((file) => {
        const { discord, cli } = this.readFile(path.join(folder, file));
        result.discord.push(...discord);
        result.cli.push(...cli);
      });

    return result;
  }

  /**
   * Load a file and sort its exports into Discord and CLI controllers.
   * An export can be a class (it will be instantiated) or an object.
   */
  private static readFile(filePath: string): Controllers {
    const result: Controllers = { discord: [], cli: [] };

    this.logger.log(`Including the commands in path ${filePath}.`);

    for (const exported of Object.values(require(filePath))) {
      const controller = this.create(exported);

      if (!controller?.name || typeof controller.execute !== "function") {
        this.logger.log(`[WARNING] Invalid command exported in ${filePath}`);
      } else if ("data" in controller) {
        result.discord.push(controller as DiscordController);
      } else if ("help" in controller) {
        result.cli.push(controller as CliController);
      }
    }

    return result;
  }

  /**
   * Instantiate the object if it is a class, else return it as is.
   */
  private static create(object: any) {
    try {
      return object?.prototype ? new object() : object;
    } catch (error) {
      this.logger.error(error);
    }
  }
}

export { ControllerLoader as CommandLoader };
