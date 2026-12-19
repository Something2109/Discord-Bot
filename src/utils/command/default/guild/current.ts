import { defineCommand } from "../../Command";
import { CliContext } from "../../Cli";

export default defineCommand({
  name: "current",
  description: "Show the server the console commands are run for",
  surfaces: ["cli"],
  run() {
    const guild = CliContext.guild;
    if (!guild) return 'No server selected, choose one with "guild use"';

    const note = CliContext.isSelected ? "" : " (the only server of the bot)";
    return `Current server: ${guild.name} (${guild.id})${note}`;
  },
});
