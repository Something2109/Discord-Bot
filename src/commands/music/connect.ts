import { defineCommand } from "../../utils/command/Command";
import { MusicManager } from "../../utils/music/MusicManager";

export default defineCommand<{ channel: string }>({
  name: "connect",
  description: "Join a voice channel of the server by its id",
  options: [{ name: "channel", description: "The id of the voice channel", required: true }],
  // On Discord the bot follows the voice channel of the user, with join
  surfaces: ["web", "cli"],
  guild: true,
  async run({ guildId, client, options }) {
    const channel = client.channels.cache.get(options.channel);
    if (!channel?.isVoiceBased() || channel.guildId !== guildId) {
      return "No voice channel of this server has this id";
    }

    const music = MusicManager.get(guildId);
    const refused = await music.connection.connect(channel);
    if (refused) return refused;
    music.connection.subcribe = music.player;
    return `Joined ${channel.name}`;
  },
});
