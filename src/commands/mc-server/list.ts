import { defineCommand } from "../../utils/command/Command";
import { ServerStatus } from "../../utils/mc-server/Server";
import { checkGuild, playersReply, server } from "./_group";

export default defineCommand({
  name: "list",
  description: "List the players are playing in the server",
  before: checkGuild,
  async run() {
    switch (await server.status()) {
      case ServerStatus.Online:
        return playersReply(
          server.playerList.length > 0
            ? "List of player"
            : "No player currently in the server"
        );
      case ServerStatus.Offline:
        return "Server is not running";
      case ServerStatus.Starting:
        return "Server is starting";
      case ServerStatus.Stopping:
        return "Server is stopping";
    }
  },
});
