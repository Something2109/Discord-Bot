import { defineCommand } from "../../utils/command/Command";
import { installVersion, pickWorld, server, worldOption } from "./_group";

export default defineCommand<{ world?: string }>({
  name: "update",
  description: "Put a Minecraft world on the latest release",
  options: [worldOption],
  permission: "ManageGuild",
  async run(context) {
    const world = pickWorld(context, context.options.world);
    if (typeof world === "string") return world;

    let release: string;
    try {
      release = (await server.jar.latest()).release;
    } catch (error) {
      return `Cannot ask Mojang for the latest release: ${(error as Error).message}`;
    }
    return installVersion(world, release, false);
  },
});
