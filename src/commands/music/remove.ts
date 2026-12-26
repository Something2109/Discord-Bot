import { defineCommand } from "../../utils/command/Command";
import { PAGE_SIZE, player, queuePage, sameChannel } from "./_group";

export default defineCommand<{ position: string; number?: number }>({
  name: "remove",
  description: "Remove the specified song from the queue",
  options: [
    {
      name: "position",
      description: "The position of the first song in the queue",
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
    const { number } = context.options;
    const asked = context.options.position.trim();
    const songs = player(context);
    // The menu and the web panel give the id of the song: the queue may have moved since they were shown
    const id = /^#(\d+)$/.exec(asked)?.[1];
    const position = id ? songs.positionOf(Number(id)) ?? 0 : Number(asked);
    const removed = Number.isInteger(position) ? songs.remove(position, number ?? null) : [];

    // Stay on the page of the removed song
    const page = queuePage(songs, Math.ceil(position / PAGE_SIZE) || 1);
    if (removed.length === 0) {
      return { ...page, description: id ? "This song is no longer in the queue" : `There is no song at ${asked}` };
    }
    const names = removed.map((info) => info.title).join(", ");
    return { ...page, description: `Removed ${names}. ${page.description}` };
  },
});
