import { defineCommand } from "../../utils/command/Command";
import { joinVoice, player, songs } from "./_group";

export default defineCommand<{ number?: number }>({
  name: "skip",
  description: "Skip to the next songs in the queue",
  options: [
    {
      name: "number",
      description: "The number of the song to skip",
      type: "integer",
    },
  ],
  guild: true,
  before: joinVoice,
  run(context) {
    const skipped = player(context).skip(context.options.number ?? null);

    if (skipped.length === 0) return "There's no song playing";
    return songs(skipped.length > 1 ? "Skip the songs:" : "Skip a song:", skipped);
  },
});
