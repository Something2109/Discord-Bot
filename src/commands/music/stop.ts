import { defineCommand } from "../../utils/command/Command";
import { joinVoice, panel, player } from "./_group";

export default defineCommand({
  name: "stop",
  description: "Stop the player",
  guild: true,
  before: joinVoice,
  run(context) {
    player(context).stop();
    return panel(player(context), "Music stopped");
  },
});
