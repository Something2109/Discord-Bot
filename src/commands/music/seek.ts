import { defineCommand } from "../../utils/command/Command";
import { formatTime, parseTime } from "../../utils/music/time";
import { joinVoice, panel, player } from "./_group";

export default defineCommand<{ time: string }>({
  name: "seek",
  description: "Play the current song from another time",
  options: [
    {
      name: "time",
      description: "Like 90, 1:30 or 1:02:03",
      required: true,
    },
  ],
  guild: true,
  before: joinVoice,
  async run(context) {
    const seconds = parseTime(context.options.time);
    if (seconds === undefined) return "Give a time like 90, 1:30 or 1:02:03";

    try {
      await player(context).seek(seconds);
    } catch (error) {
      return `Cannot seek: ${(error as Error).message}`;
    }
    return panel(player(context), `Playing from ${formatTime(seconds)}`);
  },
});
