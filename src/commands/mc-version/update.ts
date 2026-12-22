import { defineCommand } from "../../utils/command/Command";
import { checkGuild } from "../../utils/mc-server/checkGuild";
import { installVersion, server } from "./_group";

export default defineCommand({
  name: "update",
  description: "Update the Minecraft server to the latest release",
  permission: "ManageGuild",
  before: checkGuild,
  async run() {
    let release: string;
    try {
      release = (await server.jar.latest()).release;
    } catch (error) {
      return `Cannot ask Mojang for the latest release: ${(error as Error).message}`;
    }
    return installVersion(release, false);
  },
});
