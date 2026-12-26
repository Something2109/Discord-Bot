import { defineCommand } from "../../utils/command/Command";
import { musicLibrary } from "../../utils/music/sources/MusicLibrary";
import { joinVoice, player, songs } from "./_group";

export default defineCommand<{ url?: string; file?: string }>({
  name: "add",
  description: "Add a song to the player queue",
  options: [
    {
      name: "url",
      description: "A YouTube, SoundCloud or audio file (.mp3...) link, or keywords to search on YouTube",
    },
    {
      name: "file",
      description: "An audio file to upload: .mp3, .ogg, .opus, .m4a, .aac, .flac, .wav or .webm",
      type: "attachment",
    },
  ],
  guild: true,
  async before(context) {
    const { url, file } = context.options;
    if (!url && !file) return "Give a link or keywords, or on Discord attach a file";
    if (url && file) return "Give a link or a file, not both";
    // Its link would be searched on YouTube as words
    if (file && !musicLibrary.sourceOf(file)) {
      return "This file cannot be played, attach an .mp3, .ogg, .opus, .m4a, .aac, .flac, .wav or .webm";
    }
    return joinVoice(context);
  },
  async run(context) {
    const { url, file } = context.options;
    let added;
    try {
      added = await player(context).add(file ?? url ?? "", context.interaction?.user.id);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return `Cannot add the song: ${reason}`;
    }

    if (added.length === 0) return "No song found for this link or keyword";
    return songs(added.length > 1 ? "Add a list of song:" : "Add a song:", added);
  },
});
