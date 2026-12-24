import { defineCommand } from "../../utils/command/Command";
import {
  guildName,
  isManager,
  sizeText,
  statusText,
  suggestGuildWorlds,
  worlds,
} from "./_group";

export default defineCommand<{ world: string }>({
  name: "info",
  description: "Show the details of a Minecraft world",
  options: [
    {
      name: "world",
      description: "The name or folder of the world",
      required: true,
      autocomplete: suggestGuildWorlds,
    },
  ],
  run(context) {
    const scope = isManager(context) ? undefined : context.guildId ?? "";
    const world = worlds.find(context.options.world, scope);
    if (typeof world === "string") return world;

    return {
      description: world.description || "No description",
      title: `${world.name}${world.running ? " (running)" : ""}`,
      fields: [
        { name: "Folder", value: world.folder },
        { name: "Status", value: statusText(world) },
        { name: "Size", value: sizeText(worlds.size(world.id)) },
        { name: "Server", value: world.guild ? guildName(context.client, world.guild) : "Not in a server" },
      ],
    };
  },
});
