import { Client } from "discord.js";
import { CliContext, runCliCommand } from "./command/Cli";
import { Logger } from "./Logger";

/**
 * Reads the commands typed in the console line and executes them.
 */
class ConsoleClient {
  public readonly logger: Logger;

  constructor(client: Client) {
    this.logger = new Logger("CLI");
    CliContext.client = client;
  }

  /**
   * The function called when the readline interface has a new input line inserted.
   * @param input The input string from the readline interface.
   */
  execute(input: string) {
    if (input.trim().length === 0) return;

    this.logger.log(`Executing "${input}" sent from the console line interface.`);
    runCliCommand(input)
      .then((result) => result && this.logger.print(result))
      .catch((error) => this.logger.error(error, `Error executing "${input}"`));
  }
}

export { ConsoleClient };
