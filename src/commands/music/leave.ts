import { defineCommand } from "../../utils/command/Command";
import { MusicManager } from "../../utils/music/MusicManager";
import { sameChannel } from "./_group";
import { refuseWithoutVote } from "./_votes";

export default defineCommand({
  name: "leave",
  description: "Force the player to leave channel",
  guild: true,
  before: async (context) => refuseWithoutVote(context) ?? sameChannel(context),
  run(context) {
    MusicManager.destroy(context.guildId);
    return "Left the voice channel";
  },
});
