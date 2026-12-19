import { defineCommand } from "../../utils/command/Command";
import { ServerStatus } from "../../utils/mc-server/Server";
import { checkGuild, server } from "./_group";

export default defineCommand({
  name: "update",
  description: "Update the minecraft server to the latest release",
  before: checkGuild,
  async run() {
    if ((await server.status()) !== ServerStatus.Offline) {
      return "Cannot update the server while it is running";
    }

    try {
      const { version, downloaded } = await server.update();
      return downloaded
        ? `Server has been updated to ${version}`
        : `Server is already on the latest release, ${version}`;
    } catch (error) {
      return `Cannot update the server: ${(error as Error).message}`;
    }
  },
});
