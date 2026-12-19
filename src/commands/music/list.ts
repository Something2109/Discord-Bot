import { defineCommand } from "../../utils/command/Command";
import { joinVoice, player, songs } from "./_group";

export default defineCommand({
  name: "list",
  description: "List the songs in the player queue",
  guild: true,
  before: joinVoice,
  run(context) {
    const queue = player(context).list;
    return songs(
      queue.length > 0 ? "List of songs in the queue:" : "Empty queue",
      queue
    );
  },
});
