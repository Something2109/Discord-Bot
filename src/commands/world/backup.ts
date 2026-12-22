import { defineCommand } from "../../utils/command/Command";
import { config } from "../../utils/Config";
import { guildScope, suggestGuildWorlds, worlds } from "./_group";

export default defineCommand<{ world: string }>({
  name: "backup",
  description: "Copy a Minecraft world, to restore it later",
  options: [
    {
      name: "world",
      description: "The name or folder of the world",
      required: true,
      autocomplete: suggestGuildWorlds,
    },
  ],
  permission: "ManageGuild",
  async run(context) {
    const world = worlds.find(context.options.world, guildScope(context));
    if (typeof world === "string") return world;

    const refused = await worlds.backup(world.folder, Number(config.get("mc.backups")));
    return refused ?? `Backed up ${world.name}`;
  },
});
