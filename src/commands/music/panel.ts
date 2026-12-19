import { defineCommand } from "../../utils/command/Command";
import { panel, player } from "./_group";

export default defineCommand({
  name: "panel",
  description: "Show the player with buttons to control it",
  guild: true,
  run: (context) => panel(player(context), "Music player"),
});
