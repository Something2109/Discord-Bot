import { defineCommand } from "../Command";
import { CommandRegistry } from "../Registry";
import { Database } from "../../database/Database";

export default defineCommand({
  name: "refresh",
  description: "Reload the commands and send them to the servers again",
  async run() {
    Database.initiate();
    CommandRegistry.initiate();

    await Promise.all(
      Database.guildList.map((guildId) => CommandRegistry.updateCommands(guildId))
    );
    return "Finished reloading the commands";
  },
});
