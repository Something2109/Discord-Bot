import { defineCommand } from "../../../utils/command/Command";
import { Database } from "../../../utils/database/Database";
import { sameChannel } from "../_group";

export default defineCommand({
  name: "off",
  description: "Stop when the queue ends",
  guild: true,
  before: sameChannel,
  run: ({ guildId }) =>
    Database.autoplay.remove(guildId)
      ? "Autoplay is off: the music stops when the queue ends"
      : "Autoplay is already off",
});
