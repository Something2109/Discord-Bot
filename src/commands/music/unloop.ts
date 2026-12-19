import { defineCommand } from "../../utils/command/Command";
import { joinVoice, player, songs } from "./_group";

export default defineCommand({
  name: "unloop",
  description: "Continue to play the next song in the queue",
  guild: true,
  before: joinVoice,
  run(context) {
    const playing = player(context).unloop();
    if (playing.length === 0) return "Stops looping.";
    return songs(
      playing.length > 1 ? "Unloop the songs:" : "Unloop a song:",
      playing
    );
  },
});
