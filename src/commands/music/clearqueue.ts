import { defineCommand } from "../../utils/command/Command";
import { joinVoice, player, songs } from "./_group";

export default defineCommand({
  name: "clearqueue",
  description: "Clear the player queue",
  guild: true,
  before: joinVoice,
  run(context) {
    const cleared = player(context).clearqueue();
    return songs(
      cleared.length > 0 ? "Clear the queue" : "Queue is already empty",
      cleared
    );
  },
});
