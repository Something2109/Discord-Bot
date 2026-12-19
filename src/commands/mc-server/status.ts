import { defineCommand } from "../../utils/command/Command";
import { ServerStatus } from "../../utils/mc-server/Server";
import { checkGuild, server, serverReply } from "./_group";

const messages = {
  [ServerStatus.Online]: "Server is running",
  [ServerStatus.Offline]: "Server is not running",
  [ServerStatus.Starting]: "Server is starting",
  [ServerStatus.Stopping]: "Server is stopping",
};

export default defineCommand({
  name: "status",
  description: "Show the status of the minecraft server",
  before: checkGuild,
  run: async () =>
    serverReply(messages[await server.status()]),
});
