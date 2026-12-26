import { defineCommand } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";

export default defineCommand<{ enabled?: boolean }>({
  name: "voteskip",
  description: "Choose if more than half of the listeners must agree to skip a song",
  options: [{ name: "enabled", description: "True to vote, only tells if it is on when empty", type: "boolean" }],
  guild: true,
  permission: "ManageGuild",
  run({ guildId, options: { enabled } }) {
    if (enabled !== undefined) Database.voteSkip.turn(guildId, enabled);
    return Database.voteSkip.isOn(guildId)
      ? "Votes are on: more than half of the listeners must agree to skip a song. " +
          "Who added it and Move Members skip it alone"
      : "Votes are off: anyone listening can skip a song";
  },
});
