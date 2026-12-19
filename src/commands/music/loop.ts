import { defineCommand } from "../../utils/command/Command";
import { joinVoice, player, songs } from "./_group";

export default defineCommand({
  name: "loop",
  description: "Loop the playing song",
  guild: true,
  before: joinVoice,
  run(context) {
    const looped = player(context).loop();
    if (looped.length === 0) return "Starts looping.";
    return songs(looped.length > 1 ? "Loop the songs:" : "Loop a song:", looped);
  },
});
