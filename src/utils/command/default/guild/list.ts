import { defineCommand } from "../../Command";
import { CliContext } from "../../Cli";
import { MusicManager } from "../../../music/MusicManager";

export default defineCommand({
  name: "list",
  description: "List the servers the bot is in",
  surfaces: ["cli"],
  run() {
    const guilds = CliContext.guilds;
    if (guilds.length === 0) return "The bot is not in any server";

    const current = CliContext.guild?.id;
    const lines = guilds.map((guild, index) => {
      const marks = [
        guild.id === current ? "selected" : "",
        MusicManager.find(guild.id)?.connection.connected ? "in voice" : "",
      ].filter(Boolean);
      const suffix = marks.length ? ` [${marks.join(", ")}]` : "";
      return `\t${index + 1}. ${guild.name} (${guild.id})${suffix}`;
    });

    return ["Servers:", ...lines, 'Choose one with "guild use <number|name|id>"'].join(
      "\n"
    );
  },
});
