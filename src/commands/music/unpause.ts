import { defineCommand } from "../../utils/command/Command";
import { joinVoice, player } from "./_group";

export default defineCommand({
  name: "unpause",
  description: "Unpause the player",
  guild: true,
  before: joinVoice,
  run: (context) =>
    player(context).unpause()
      ? "Unpaused the player"
      : "Failed to unpause the player",
});
