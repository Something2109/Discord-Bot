import { defineCommand } from "../../utils/command/Command";
import { backupText, guildScope, suggestGuildWorlds, worlds } from "./_group";

export default defineCommand<{ world: string }>({
  name: "backups",
  description: "List the backups of a Minecraft world",
  options: [
    {
      name: "world",
      description: "The name or folder of the world",
      required: true,
      autocomplete: suggestGuildWorlds,
    },
  ],
  run(context) {
    const world = worlds.find(context.options.world, guildScope(context));
    if (typeof world === "string") return world;

    const list = worlds.backups(world.folder);
    if (list.length === 0) return `${world.name} has no backup`;

    return {
      title: `Backups of ${world.name}`,
      description: list.map((backup) => `${backup.id} · ${backupText(backup)}`).join("\n"),
    };
  },
});
