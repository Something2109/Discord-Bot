import { defineCommand } from "../../utils/command/Command";
import { brokenFile, guildScope, suggestGuildWorlds, worlds } from "./_group";

export default defineCommand<{ world: string; name: string }>({
  name: "rename",
  description: "Change the name shown for a Minecraft world",
  options: [
    {
      name: "world",
      description: "The name or folder of the world",
      required: true,
      autocomplete: suggestGuildWorlds,
    },
    { name: "name", description: "The new name", required: true },
  ],
  permission: "ManageGuild",
  run(context) {
    const world = worlds.find(context.options.world, guildScope(context));
    if (typeof world === "string") return world;
    const broken = brokenFile(world);
    if (broken) return broken;

    worlds.rename(world.id, context.options.name);
    return `Renamed ${world.name} to ${context.options.name}`;
  },
});
