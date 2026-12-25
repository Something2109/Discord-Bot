import { Client, ClientOptions, Events } from "discord.js";
import fs from "node:fs";
import path from "node:path";
import { Database } from "./database/Database";
import { Logger } from "./Logger";
const rootPath = path.dirname(path.dirname(__filename));

/**
 * The class responsible for communicating and executing
 * Discord related interactions.
 * Contains functions for updating and managing commands
 * and events of the bot.
 */
class CustomClient extends Client {
  public readonly logger: Logger;

  constructor(options: ClientOptions) {
    super(options);

    this.logger = new Logger("BOT");

    this.logger.log("Creating client");

    // Without a listener, an "error" event is thrown and stops the bot
    this.on(Events.Error, (error) => this.logger.error(error, "Client error"));
    this.on(Events.Warn, (message) => this.logger.warn(message));
  }

  /**
   * Add the guilds joined while the bot was offline to the database.
   * @returns The guilds the bot is in: the commands of a guild it left would fail at each start.
   */
  public async existingGuildCheck(): Promise<string[]> {
    const guildIds = [...(await this.guilds.fetch()).keys()];

    for (const guildId of guildIds) {
      if (!Database.guildList.includes(guildId)) {
        Database.add(guildId);

        this.logger.log(`Added existing guild ${guildId} to the database`);
      }
    }
    return guildIds;
  }

  /**
   * Load the event from all the event declaration files
   * located in the events folder from the root.
   */
  public initiateEvent() {
    const eventsPath = path.join(rootPath, "events");
    const eventFiles = fs
      .readdirSync(eventsPath)
      .filter((file: string) => file.endsWith(".js") && !file.endsWith(".test.js"));

    for (const file of eventFiles) {
      const filePath = path.join(eventsPath, file);
      const event = require(filePath);
      // Log the errors of an event, sync or async, instead of leaving them unhandled
      const listener = (...args: unknown[]) =>
        Promise.resolve()
          .then(() => event.execute(...args))
          .catch((error) =>
            this.logger.error(error, `Error in the ${event.name} event`)
          );

      event.once
        ? this.once(event.name, listener)
        : this.on(event.name, listener);
    }
  }
}

export { CustomClient };
