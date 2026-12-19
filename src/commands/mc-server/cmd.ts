import { defineCommand } from "../../utils/command/Command";
import { server } from "./_group";

export default defineCommand<{ command: string }>({
  name: "cmd",
  description: "Run a command in the Minecraft server console",
  options: [
    {
      name: "command",
      description: "The command, like: say hello or whitelist add Steve",
      required: true,
    },
  ],
  // Any command of the server, so only for the owner of the bot
  surfaces: ["cli"],
  run({ options }) {
    return server.command(options.command)
      ? `Sent "${options.command}", the answer is in the server log`
      : "Server is not running";
  },
});
