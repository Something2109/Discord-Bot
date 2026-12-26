import { defineCommand } from "../../../utils/command/Command";
import { Database } from "../../../utils/database/Database";
import { songsOf } from "./_group";

export default defineCommand({
  name: "show",
  description: "Show if the music goes on when the queue ends",
  guild: true,
  run({ guildId }) {
    const playlist = Database.autoplay.get(guildId);
    return playlist === undefined ? "Autoplay is off" : `Autoplay is on, with ${songsOf(playlist)}`;
  },
});
