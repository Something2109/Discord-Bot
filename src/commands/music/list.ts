import { defineCommand } from "../../utils/command/Command";
import { player, queuePage } from "./_group";

export default defineCommand<{ page?: number }>({
  name: "list",
  description: "List the songs in the player queue",
  options: [
    { name: "page", description: "The page of the queue", type: "integer" },
  ],
  guild: true,
  // Seeing the queue does not need the voice channel
  run: (context) => queuePage(player(context), context.options.page ?? 1),
});
