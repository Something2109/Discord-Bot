import { GuildMember, PermissionFlagsBits } from "discord.js";
import type { GuildContext } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { MusicManager } from "../../utils/music/MusicManager";

/** Who must agree before the song playing is cut, undefined if the user decides alone. */
function voteOf({ guildId, interaction }: GuildContext) {
  const song = MusicManager.find(guildId)?.player.current;
  // The console and the web panel are for the owner of the bot
  if (!interaction || !song || !Database.voteSkip.isOn(guildId)) return undefined;
  if ((interaction.member as GuildMember).permissions.has(PermissionFlagsBits.MoveMembers)) return undefined;

  const members = interaction.guild?.members.me?.voice.channel?.members;
  const listeners = [...(members?.values() ?? [])].filter(({ user }) => !user.bot).map(({ id }) => id);
  const user = interaction.user.id;
  return listeners.some((id) => id !== user) ? { song, user, listeners } : undefined;
}

/**
 * Vote to skip the song playing.
 * @returns The votes still missing, undefined if it can be skipped now.
 */
export function voteToSkip(context: GuildContext, number = 1): string | undefined {
  const vote = voteOf(context);
  if (!vote) return undefined;
  const { song, user, listeners } = vote;
  if (number > 1) return "This server votes to skip: only Move Members can skip several songs at once";
  // Who asked for a song may change their mind
  if (song.by === user) return undefined;
  const { votes, needed } = MusicManager.get(context.guildId).skipVotes.add(song, user, listeners);
  return votes >= needed ? undefined : `${votes} of ${needed} votes to skip ${song.title}. Press Skip to vote`;
}

/** Refuses what would cut the song without the votes of those who listen. */
export function refuseWithoutVote(context: GuildContext): string | undefined {
  if (voteOf(context)) return "This server votes to skip: only Move Members can do this while others listen";
}
