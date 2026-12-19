import { defineCommand } from "../../utils/command/Command";
import { guildName, worlds } from "./_group";

export default defineCommand<{ world: string }>({
  name: "deny",
  description: "Stop this server from starting a Minecraft world",
  options: [
    {
      name: "world",
      description: "The name or folder of the world",
      required: true,
      autocomplete: ({ typed, guildId }) =>
        worlds.suggest(typed, guildId ?? ""),
    },
  ],
  permission: "ManageGuild",
  guild: true,
  run(context) {
    const world = worlds.find(context.options.world, context.guildId);
    if (typeof world === "string") return world;

    worlds.deny(context.guildId, world.folder);
    return `${guildName(context.client, context.guildId)} can no longer start ${world.name}`;
  },
});
