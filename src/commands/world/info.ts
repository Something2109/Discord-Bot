import { defineCommand } from "../../utils/command/Command";
import {
  guildScope,
  serverText,
  sizeText,
  statusText,
  suggestGuildWorlds,
  versionText,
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
    const scope = guildScope(context);
    const world = worlds.find(context.options.world, scope);
    if (typeof world === "string") return world;

    const error = worlds.fileError(world.id);
    const fields = [
      { name: "Folder", value: world.folder },
      { name: "Status", value: statusText(world) },
      { name: "Version", value: versionText(world) },
      { name: "Size", value: sizeText(worlds.size(world.id)) },
    ];
    // On Discord every world is of this guild
    if (scope === undefined) fields.push({ name: "Server", value: serverText(context.client, world) });
    if (error) fields.push({ name: "Broken file", value: error });

    return {
      description: world.description || "No description",
      title: `${world.name}${world.running ? " (running)" : ""}`,
      fields,
    };
  },
});
