import { defineCommand } from "../../utils/command/Command";
import { backupText, guildScope, suggestGuildWorlds, worlds } from "./_group";

export default defineCommand<{ world: string; backup: string }>({
  name: "restore",
  description: "Replace a Minecraft world by one of its backups",
  options: [
    {
      name: "world",
      description: "The name or folder of the world",
      required: true,
      autocomplete: suggestGuildWorlds,
    },
    {
      name: "backup",
      description: "The backup to restore",
      required: true,
      autocomplete: (query) => {
        const world = worlds.find(query.given.world ?? "", guildScope(query));
        if (typeof world === "string") return [];
        return worlds
          .backups(world.folder)
          .filter((backup) => backup.id.includes(query.typed))
          .map((backup) => ({ name: backupText(backup), value: backup.id }));
      },
    },
  ],
  permission: "ManageGuild",
  async run(context) {
    const world = worlds.find(context.options.world, guildScope(context));
    if (typeof world === "string") return world;

    const result = await worlds.restore(world.folder, context.options.backup);
    if (typeof result === "string") return result;

    return result.movedTo
      ? `Restored ${world.name}, the world it replaced is in ${result.movedTo}`
      : `Restored ${world.name}`;
  },
});
