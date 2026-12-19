import { defineCommand } from "../../utils/command/Command";
import { worlds } from "./_group";

export default defineCommand<{ world: string }>({
  name: "delete",
  description: "Move a world to the .trash folder and forget its information",
  options: [
    {
      name: "world",
      description: "The name or folder of the world",
      required: true,
      autocomplete: ({ typed }) => worlds.suggest(typed),
    },
  ],
  // Moves a folder on the disk, so only from the console
  surfaces: ["cli"],
  run({ options }) {
    const world = worlds.find(options.world);
    if (typeof world === "string") return world;

    const result = worlds.trash(world.folder);
    if (typeof result === "string") return result;

    return result.movedTo
      ? `Moved ${world.name} to ${result.movedTo}`
      : `Forgot ${world.name}, its folder was already gone`;
  },
});
