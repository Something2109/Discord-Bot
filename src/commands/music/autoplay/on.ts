import { defineCommand } from "../../../utils/command/Command";
import { Database } from "../../../utils/database/Database";
import { MusicManager } from "../../../utils/music/MusicManager";
import { sameChannel } from "../_group";
import { nameOption, noGuildData, playlists, unknown } from "../playlist/_group";
import { songsOf } from "./_group";

export default defineCommand<{ playlist?: string }>({
  name: "on",
  description: "When the queue ends, go on with random songs of the saved playlists",
  options: [
    { ...nameOption, name: "playlist", description: "Only the songs of this playlist, all if empty", required: false },
  ],
  guild: true,
  before: sameChannel,
  run(context) {
    const { guildId, options } = context;
    const saved = playlists(context);
    if (!saved) return noGuildData;
    if (saved.list().length === 0) return "Save a playlist first, with /music playlist save";
    const playlist = options.playlist ? saved.find(options.playlist) : "";
    if (playlist === undefined) return unknown(options.playlist!);

    Database.autoplay.set(guildId, playlist);
    // Already in a channel with nothing left to play: no song will end to go on from
    const music = MusicManager.find(guildId);
    if (music?.connection.connected && !music.player.current && music.player.list.length === 0) {
      const song = Database.autoplay.pick(guildId);
      if (song) music.player.enqueue([song]);
    }
    return `Autoplay is on: when the queue ends, random songs of ${songsOf(playlist)} are played`;
  },
});
