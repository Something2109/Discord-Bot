import { defineCommand } from "../../utils/command/Command";
import { joinVoice } from "./_group";

export default defineCommand({
  name: "join",
  description: "Force the player to join channel",
  // Joins the voice channel of the user, so only from Discord
  surfaces: ["discord"],
  guild: true,
  before: joinVoice,
  run: () => "Join the voice channel",
});
