import { defineCommand } from "../../utils/command/Command";
import { ServerStatus } from "../../utils/mc-server/Server";
import { checkGuild } from "../../utils/mc-server/checkGuild";
import { server, serverPanel } from "./_group";

const messages = {
  [ServerStatus.Online]: "Failed to stop server",
  [ServerStatus.Offline]: "Server has already stopped",
  [ServerStatus.Starting]: "Server is starting",
  [ServerStatus.Stopping]: "Server is stopping",
};

export default defineCommand({
  name: "stop",
  description: "Stop the minecraft server",
  before: checkGuild,
  run: async (context) => serverPanel(messages[await server.stop()], context),
});
