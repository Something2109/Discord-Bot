import { escapeMarkdown } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { checkGuild } from "../../utils/mc-server/checkGuild";
import { whitelist } from "../../utils/mc-server/instance";
import { server } from "./_group";
import { allowedOnDiscord, DISCORD_HELP } from "./_console";

export default defineCommand<{ command: string }>({
  name: "cmd",
  description: "Run a command in the Minecraft server console",
  options: [
    {
      name: "command",
      description: `The command, on Discord only: ${DISCORD_HELP}`,
      required: true,
    },
  ],
  permission: "ManageGuild",
  before: checkGuild,
  run({ options, source }) {
    const command = options.command.trim().replace(/^\//, "");
    // A new line would send a second command to the server
    if (/[\r\n]/.test(command)) return "Send one command at a time";
    if (source === "discord" && !allowedOnDiscord(command)) {
      return `This command can only be sent from the console, Discord can send: ${DISCORD_HELP}`;
    }

    const changed = whitelist.run(command, source === "discord" ? escapeMarkdown : undefined);
    if (changed) return changed;

    return server.command(command)
      ? `Sent "${command}", the answer is in the server log`
      : "Server is not running";
  },
});
