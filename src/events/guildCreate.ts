import { Events, Guild } from "discord.js";
import { CommandRegistry } from "../utils/command/Registry";
import { Database } from "../utils/database/Database";

module.exports = {
  name: Events.GuildCreate,
  async execute(guild: Guild) {
    Database.add(guild.id);
    await CommandRegistry.updateCommands(guild.id);
  },
};
