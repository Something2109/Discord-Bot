import { defineCommand } from "../../utils/command/Command";
import { joinVoice, panel, player } from "./_group";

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

    if (skipped.length === 0) return panel(player(context), "There's no song playing");
    const names = skipped.map((info) => info.title).join(", ");
    return panel(player(context), `Skipped ${names}`);
  },
});
