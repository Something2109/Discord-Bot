import { defineCommand } from "../../utils/command/Command";
import { PAGE_SIZE, player, queuePage, sameChannel } from "./_group";

export default defineCommand<{ position: number; number?: number }>({
  name: "remove",
  description: "Remove the specified song from the queue",
  options: [
    {
      name: "position",
      description: "The position of the first song in the queue",
      type: "integer",
      required: true,
    },
    {
      name: "number",
      description: "The number of the song to remove",
      type: "integer",
    },
  ],
  guild: true,
  before: sameChannel,
  run(context) {
    const { position, number } = context.options;
    const removed = player(context).remove(position, number ?? null);

    // Stay on the page of the removed song
    const page = queuePage(player(context), Math.ceil(position / PAGE_SIZE));
    if (removed.length === 0) {
      return { ...page, description: "Failed to remove song from the queue" };
    }
    const names = removed.map((info) => info.title).join(", ");
    return { ...page, description: `Removed ${names}. ${page.description}` };
  },
});
