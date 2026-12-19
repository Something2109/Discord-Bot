import { defineCommand } from "../../utils/command/Command";
import { joinVoice, player } from "./_group";

export default defineCommand({
  name: "pause",
  description: "Pause the player",
  guild: true,
  before: joinVoice,
  run: (context) =>
    player(context).pause() ? "Paused the player" : "Failed to pause the player",
});
