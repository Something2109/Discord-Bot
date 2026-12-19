import { defineCommand } from "../../utils/command/Command";
import { joinVoice, panel, player } from "./_group";

export default defineCommand({
  name: "loop",
  description: "Loop the playing song",
  guild: true,
  before: joinVoice,
  run(context) {
    const looped = player(context).loop();
    return panel(
      player(context),
      looped.length > 0 ? `Looping ${looped[0].title}` : "Starts looping"
    );
  },
});
