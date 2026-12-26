import { escapeMarkdown } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { checkGuild, checkWhitelistGuild } from "../../utils/mc-server/checkGuild";
import { whitelist } from "../../utils/mc-server/instance";
import { Whitelist } from "../../utils/mc-server/Whitelist";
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
      // Like the JSON of tellraw
      raw: true,
    },
  ],
  permission: "ManageGuild",
  before: checkGuild,
  async run(context) {
    const { options, source } = context;
    const command = options.command.trim().replace(/^\//, "");
    // A new line would send a second command to the server
    if (/[\r\n]/.test(command)) return "Send one command at a time";
    if (source === "discord" && !allowedOnDiscord(command)) {
      return `This command can only be sent from the console, Discord can send: ${DISCORD_HELP}`;
    }

    const refused = Whitelist.changes(command) ? await checkWhitelistGuild(context) : undefined;
    if (refused) return refused;
    const changed = whitelist.run(command, source === "discord" ? escapeMarkdown : undefined);
    if (changed) return changed;

    return server.command(command)
      ? `Sent "${command}", the answer is in the server log`
      : "Server is not running";
  },
});
