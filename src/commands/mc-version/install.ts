import { defineCommand } from "../../utils/command/Command";
import { installVersion, pickWorld, suggestVersions, worldOption } from "./_group";

export default defineCommand<{ version: string; world?: string }>({
  name: "install",
  description: "Put a Minecraft world on a version",
  options: [
    {
      name: "version",
      description: "The version, like 1.21.4",
      required: true,
      autocomplete: suggestVersions,
    },
    worldOption,
  ],
  permission: "ManageGuild",
  async run(context) {
    const world = pickWorld(context, context.options.world);
    if (typeof world === "string") return world;

    return installVersion(world, context.options.version.trim(), context.source === "cli");
  },
});
