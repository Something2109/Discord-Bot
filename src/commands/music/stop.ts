import { defineCommand } from "../../utils/command/Command";
import { joinVoice, player } from "./_group";

export default defineCommand({
  name: "stop",
  description: "Stop the player",
  guild: true,
  before: joinVoice,
  run(context) {
    player(context).stop();
    return "Music stopped";
  },
});
