import { defineCommand } from "../../utils/command/Command";
import { joinVoice, panel, player } from "./_group";

export default defineCommand({
  name: "pause",
  description: "Pause the player",
  guild: true,
  before: joinVoice,
  run(context) {
    const done = player(context).pause();
    return panel(player(context), done ? "Paused the player" : "Failed to pause the player");
  },
});
