import { defineCommand } from "../../utils/command/Command";
import { guildScope, suggestGuildWorlds, worlds } from "./_group";

export default defineCommand<{ world: string; description: string }>({
  name: "describe",
  description: "Change the description of a Minecraft world",
  options: [
    {
      name: "world",
      description: "The name or folder of the world",
      required: true,
      autocomplete: suggestGuildWorlds,
    },
    {
      name: "description",
      description: "The new description, none to remove it",
      required: true,
    },
  ],
  permission: "ManageGuild",
  run(context) {
    const world = worlds.find(context.options.world, guildScope(context));
    if (typeof world === "string") return world;
    const broken = worlds.cannotWrite(world);
    if (broken) return broken;

    const typed = context.options.description.trim();
    const description = typed === "none" ? "" : typed;
    const done = `${description ? "Changed" : "Removed"} the description of ${world.name}`;
    return worlds.describe(world.id, description) ?? done;
  },
});
