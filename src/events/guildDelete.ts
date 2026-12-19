import { Events, Guild } from "discord.js";
import { Database } from "../utils/database/Database";

module.exports = {
  name: Events.GuildDelete,
  async execute(guild: Guild) {
    Database.remove(guild.id);
  },
};
