import { defineCommand } from "../../utils/command/Command";
import { checkGuild } from "../../utils/mc-server/checkGuild";
import { serverPanel } from "./_group";

export default defineCommand({
  name: "status",
  description: "Show the status of the minecraft server, with buttons to control it",
  before: checkGuild,
  run: (context) => serverPanel.reply("Minecraft server", context),
});
