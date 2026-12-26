import { defineCommand } from "../../../utils/command/Command";
import { joinVoice, panel, player } from "../_group";
import { nameOption, noGuildData, playlists, unknown } from "./_group";

export default defineCommand<{ name: string }>({
  name: "play",
  description: "Add the songs of a playlist to the player queue",
  options: [nameOption],
  guild: true,
  async before(context) {
    const { name } = context.options;
    const saved = playlists(context);
    if (!saved) return noGuildData;
    // Checked first, so the bot does not join for nothing
    return saved.find(name) === undefined ? unknown(name) : joinVoice(context);
  },
  run(context) {
    const { name } = context.options;
    const songs = playlists(context)?.songs(name);
    if (!songs) return unknown(name);

    player(context).enqueue(songs, context.interaction?.user.id);
    return panel(player(context), `Added ${songs.length} songs of ${name}`);
  },
});
