import { Events } from "discord.js";
import { VoiceState } from "discord.js";
import { MusicManager } from "../utils/music/MusicManager";

module.exports = {
  name: Events.VoiceStateUpdate,
  execute(oldState: VoiceState, newState: VoiceState) {
    const members = oldState.channel?.members;

    // Leave when the bot is the last one in the voice channel of this guild
    if (members?.size === 1 && members.has(process.env.CLIENT_ID!)) {
      MusicManager.destroy(oldState.guild.id);
    }
  },
};
