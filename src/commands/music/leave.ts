import { defineCommand } from "../../utils/command/Command";
import { MusicManager } from "../../utils/music/MusicManager";

export default defineCommand({
  name: "leave",
  description: "Force the player to leave channel",
  guild: true,
  run(context) {
    MusicManager.destroy(context.guildId);
    return "Left the voice channel";
  },
});
