import { defineCommand } from "../../utils/command/Command";
import { ServerStatus } from "../../utils/mc-server/Server";
import { checkGuild, server, serverReply } from "./_group";

export default defineCommand({
  name: "update",
  description: "Update the minecraft server",
  before: checkGuild,
  async run(context) {
    if ((await server.status()) !== ServerStatus.Offline) {
      return serverReply("Cannot update server while it is running", context);
    }

    await server.update();
    return serverReply("Server has been updated to the newest version", context);
  },
});
