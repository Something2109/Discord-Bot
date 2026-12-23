import { defineCommand } from "../../utils/command/Command";
import { ServerStatus } from "../../utils/mc-server/Server";
import { checkGuild } from "../../utils/mc-server/checkGuild";
import { server, serverPanel } from "./_group";

export default defineCommand({
  name: "list",
  description: "List the players are playing in the server",
  before: checkGuild,
  async run(context) {
    const status = await server.status();
    const description =
      status !== ServerStatus.Online
        ? "Server is not running"
        : server.playerList.length > 0
        ? "Players in the server"
        : "No player currently in the server";
    return serverPanel.reply(description, context);
  },
});
