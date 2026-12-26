import { defineCommand } from "../../utils/command/Command";
import { joinVoice, panel, player } from "./_group";
import { refuseWithoutVote } from "./_votes";

export default defineCommand({
  name: "stop",
  description: "Stop the player",
  guild: true,
  before: async (context) => refuseWithoutVote(context) ?? joinVoice(context),
  run(context) {
    player(context).stop();
    return panel(player(context), "Music stopped");
  },
});
