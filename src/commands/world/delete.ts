import { defineCommand } from "../../utils/command/Command";
import { worlds } from "./_group";

export default defineCommand<{ world: string }>({
  name: "delete",
  description: "Move a world to the .trash folder",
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

    let result: ReturnType<typeof worlds.trash>;
    try {
      result = worlds.trash(world.id);
    } catch (error) {
      return `Cannot delete ${world.name}: ${(error as Error).message}`;
    }
    if (typeof result === "string") return result;

    return `Moved ${world.name} and its backups to ${result.movedTo}`;
  },
});
