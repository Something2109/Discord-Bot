import { Events, Guild } from "discord.js";
import { Database } from "../utils/database/Database";
import { MusicManager } from "../utils/music/MusicManager";

module.exports = {
  name: Events.GuildDelete,
  async execute(guild: Guild) {
    MusicManager.destroy(guild.id);
    Database.remove(guild.id);
  },
};
