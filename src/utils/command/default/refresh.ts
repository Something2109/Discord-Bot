import { defineCommand } from "../Command";
import { CommandRegistry } from "../Registry";
import { Database } from "../../database/Database";

export default defineCommand({
  name: "refresh",
  description: "Reload the commands and send them to the servers again",
  // Acts on every server, so for the owner of the bot only
  surfaces: ["cli", "web"],
  async run() {
    Database.initiate();
    CommandRegistry.initiate();

    await Promise.all(
      Database.guildList.map((guildId) => CommandRegistry.updateCommands(guildId))
    );
    return "Finished reloading the commands";
  },
});
