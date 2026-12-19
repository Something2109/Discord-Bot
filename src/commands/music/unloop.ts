import { defineCommand } from "../../utils/command/Command";
import { joinVoice, panel, player } from "./_group";

export default defineCommand({
  name: "unloop",
  description: "Continue to play the next song in the queue",
  guild: true,
  before: joinVoice,
  run(context) {
    player(context).unloop();
    return panel(player(context), "Stopped looping");
  },
});
