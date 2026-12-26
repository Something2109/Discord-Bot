import { GuildMember, PermissionFlagsBits, SendableChannels } from "discord.js";
import {
  GuildContext,
  Reply,
  Result,
  defineGroup,
} from "../../utils/command/Command";
import { Player } from "../../utils/music/Player";
import { AudioInfo } from "../../utils/music/sources/MusicSource";
import { MusicManager } from "../../utils/music/MusicManager";
import { formatTime } from "../../utils/music/time";
import { voiceRefusal } from "../../utils/music/voiceRule";

export default defineGroup({
  description: "Play music from YouTube and SoundCloud",
  title: "Music Player",
});

/**
 * The player of the guild of the command.
 */
export function player(context: GuildContext) {
  return MusicManager.get(context.guildId).player;
}

/**
 * On Discord, refuse the command of someone outside the voice channel
 * the bot plays to.
 */
export async function sameChannel({ interaction }: GuildContext): Promise<Result | void> {
  if (!interaction) return;

  const member = interaction.member as GuildMember;
  const channel = interaction.guild?.members.me?.voice.channel;
  return voiceRefusal({
    botChannel: channel?.id,
    memberChannel: member.voice.channel?.id,
    listeners: channel?.members.filter((other) => !other.user.bot).size ?? 0,
    canMove: member.permissions.has(PermissionFlagsBits.MoveMembers),
  });
}

/**
 * Join the voice channel of the user who sent the command,
 * and send the player updates to the channel of the command.
 * Only on Discord: from the console there is no user to follow.
 */
export async function joinVoice(context: GuildContext): Promise<Result | void> {
  const interaction = context.interaction;
  if (!interaction) return;

  const refused = await sameChannel(context);
  if (refused) return refused;

  const music = MusicManager.get(context.guildId);
  music.updater.channel = interaction.channel as SendableChannels;

  const channel = (interaction.member as GuildMember).voice.channel;
  if (!channel) return "You need to join a voice channel to play the music";
  const notJoined = await music.connection.connect(channel);
  if (notJoined) return notJoined;
  music.connection.subcribe = music.player;
}

/** Songs shown on a page of the queue. */
export const PAGE_SIZE = 10;

/**
 * The control panel of the player: the song playing, the next ones,
 * and buttons to pause, skip, stop, loop and see the queue.
 * @param description What the command did, shown on top.
 */
export function panel(player: Player, description: string): Reply {
  const current = player.current;
  const queue = player.list;
  const length = Number(current?.length);
  const times = [player.position, length || undefined].filter((time) => time !== undefined).map(formatTime);
  const progress = player.position === undefined ? "" : ` (${times.join(" / ")})`;
  const next = queue
    .slice(0, 3)
    .map((info, index) => `${index + 1}. ${info.title}`)
    .join("\n");

  return {
    description,
    fields: [
      {
        name: (player.isPaused ? "Paused" : "Now playing") + progress,
        value: current ? `${current.title}\n${current.url}` : "Nothing",
      },
      {
        name: `Next (${queue.length} in the queue)`,
        value: next || "The queue is empty",
      },
      { name: "Loop", value: player.isLooping ? "On" : "Off" },
    ],
    buttons: [
      player.isPaused
        ? { label: "▶ Resume", command: "music unpause", style: "success" }
        : { label: "⏸ Pause", command: "music pause", disabled: !current },
      { label: "⏭ Skip", command: "music skip", disabled: !current },
      { label: "⏹ Stop", command: "music stop", style: "danger", disabled: !current },
      player.isLooping
        ? { label: "🔁 Loop on", command: "music unloop", style: "primary" }
        : { label: "🔁 Loop off", command: "music loop" },
      { label: "📃 Queue", command: "music list" },
    ],
  };
}

/**
 * The songs of a page as fields, numbered from the start of the list.
 * @param page The page, from 1, kept inside the pages.
 */
export function songPage(list: AudioInfo[], page: number) {
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  page = Math.min(Math.max(1, Math.floor(page)), pages);
  const start = (page - 1) * PAGE_SIZE;
  const fields = list.slice(start, start + PAGE_SIZE).map((info, index) => ({
    name: `${start + index + 1}. ${info.title}`,
    value: info.url,
  }));
  return { page, pages, start, fields };
}

/**
 * A page of the queue, with buttons to turn the pages
 * and a menu to remove a song of the page.
 * @param wanted The page, from 1, kept inside the pages.
 */
export function queuePage(player: Player, wanted = 1): Reply {
  const queue = player.list;
  const { page, pages, start, fields } = songPage(queue, wanted);

  return {
    description:
      queue.length > 0
        ? `Queue, page ${page} of ${pages}:`
        : "The queue is empty",
    fields,
    buttons: [
      { label: "◀", command: `music list ${page - 1}`, disabled: page <= 1 },
      { label: "▶", command: `music list ${page + 1}`, disabled: page >= pages },
      { label: "🔀 Shuffle", command: "music shuffle", disabled: queue.length < 2 },
      { label: "🎛 Panel", command: "music panel" },
    ],
    select: {
      placeholder: "Remove a song",
      command: "music remove",
      choices: fields.map(({ name }, index) => ({ name, value: `#${queue[start + index].id}` })),
    },
  };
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
