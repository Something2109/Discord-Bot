import { Events, VoiceState } from "discord.js";
import { MusicManager } from "../utils/music/MusicManager";

module.exports = {
  name: Events.VoiceStateUpdate,
  execute(oldState: VoiceState, newState: VoiceState) {
    const me = oldState.client.user.id;
    // Moved by someone, not joining: the owner may send it to an empty channel
    const moved = oldState.id === me && oldState.channel;
    const members = (moved ? newState : oldState).channel?.members;
    if (!members?.has(me)) return;

    // Leave when nobody is left to listen in the voice channel of the bot, other bots not counted
    if ([...members.values()].every((member) => member.user.bot)) {
      MusicManager.destroy(oldState.guild.id);
    }
  },
};
