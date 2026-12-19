import { defineCommand } from "../../utils/command/Command";
import { joinVoice, panel, player } from "./_group";

export default defineCommand({
  name: "unpause",
  description: "Unpause the player",
  guild: true,
  before: joinVoice,
  run(context) {
    const done = player(context).unpause();
    return panel(
      player(context),
      done ? "Unpaused the player" : "Failed to unpause the player"
    );
  },
});
