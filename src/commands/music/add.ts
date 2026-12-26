import { defineCommand } from "../../utils/command/Command";
import { joinVoice, player, songs } from "./_group";

export default defineCommand<{ url: string }>({
  name: "add",
  description: "Add a song to the player queue",
  options: [
    {
      name: "url",
      description: "A YouTube, SoundCloud or audio file (.mp3...) link, or keywords to search on YouTube",
      required: true,
    },
  ],
  guild: true,
  before: joinVoice,
  async run(context) {
    let added;
    try {
      added = await player(context).add(context.options.url);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return `Cannot add the song: ${reason}`;
    }

    if (added.length === 0) return "No song found for this link or keyword";
    return songs(added.length > 1 ? "Add a list of song:" : "Add a song:", added);
  },
});
