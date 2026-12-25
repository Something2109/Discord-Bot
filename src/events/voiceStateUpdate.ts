import { Events, VoiceState } from "discord.js";
import { MusicManager } from "../utils/music/MusicManager";

module.exports = {
  name: Events.VoiceStateUpdate,
  execute(oldState: VoiceState) {
    const members = oldState.channel?.members;
    if (!members?.has(oldState.client.user.id)) return;

    // Leave when nobody is left to listen in the voice channel of the bot, other bots not counted
    if ([...members.values()].every((member) => member.user.bot)) {
      MusicManager.destroy(oldState.guild.id);
    }
  },
};
