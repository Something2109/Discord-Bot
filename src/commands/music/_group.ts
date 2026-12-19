import { GuildMember, SendableChannels } from "discord.js";
import {
  GuildContext,
  Reply,
  Result,
  defineGroup,
} from "../../utils/command/Command";
import { AudioInfo } from "../../utils/music/Player";
import { MusicManager } from "../../utils/music/MusicManager";

export default defineGroup({
  description: "Play music from YouTube",
  title: "Music Player",
});

/**
 * The player of the guild of the command.
 */
export function player(context: GuildContext) {
  return MusicManager.get(context.guildId).player;
}

/**
 * Join the voice channel of the user who sent the command,
 * and send the player updates to the channel of the command.
 * Only on Discord: from the console there is no user to follow.
 */
export async function joinVoice(context: GuildContext): Promise<Result | void> {
  const interaction = context.interaction;
  if (!interaction) return;

  const music = MusicManager.get(context.guildId);
  music.updater.channel = interaction.channel as SendableChannels;

  const member = interaction.member as GuildMember;
  if (!music.connection.connect(member.voice.channel)) {
    return "You need to join a voice channel to play the music";
  }
  music.connection.subcribe = music.player.player;
}

/**
 * A reply listing songs.
 */
export function songs(description: string, list: AudioInfo[]): Reply {
  return {
    description,
    fields: list.map((info, index) => ({
      name: `${index + 1}. ${info.title}`,
      value: info.url,
    })),
  };
}
