import { AudioPlayerStatus } from "@discordjs/voice";
import type { VoiceBasedChannel } from "discord.js";
import { Logger } from "../Logger";
import { Updater } from "../Updater";
import { Connection } from "./Connection";
import { Player } from "./Player";
import { SkipVotes } from "./SkipVotes";
import { AudioInfo } from "./sources/MusicSource";

/** What a guild listens to, to go on after the bot restarts. */
type SavedQueue = {
  playing?: AudioInfo;
  /** How far the song playing is, in whole seconds. */
  position: number;
  looping: boolean;
  /** The songs after the one playing. */
  songs: AudioInfo[];
};

/** Where the queues are kept, faked in the tests. */
interface QueueStore {
  all(): Map<string, SavedQueue>;
  save(guildId: string, queue: SavedQueue): void;
  move(guildId: string, position: number): void;
  delete(guildId: string): void;
}

/** Where the songs played are counted, faked in the tests. */
type PlayStore = { add(guildId: string, song: AudioInfo, time: number): void };

/** Where the songs to go on with come from, faked in the tests. */
type SongPicker = { pick(guildId: string): AudioInfo | undefined };

/** How often the queues are saved, so a crash loses little, in milliseconds. */
const SAVE_TIME = 5000;

/**
 * The music state of one guild: its own player queue,
 * voice connection and the channel to send updates to.
 */
class GuildMusic {
  readonly player: Player;
  readonly connection: Connection;
  readonly updater: Updater;
  readonly skipVotes = new SkipVotes();
  /** The last song counted: a loop or a seek plays the same one again. */
  private counted?: AudioInfo;

  /**
   * @param played Called once for each song that starts playing.
   * @param refill Gives the song to go on with when the queue ends.
   */
  constructor(played: (song: AudioInfo) => void, refill: () => AudioInfo | undefined) {
    this.player = new Player();
    this.player.refill = refill;
    this.connection = new Connection();
    this.updater = new Updater("Music Player");
    this.player.updater = this.updater;
    this.player.on(AudioPlayerStatus.Playing, () => {
      const song = this.player.current;
      if (!song || song === this.counted) return;
      this.counted = song;
      played(song);
    });
  }

  /** Take the songs of before a restart. The one that was playing is counted already. */
  hold(queue: SavedQueue) {
    this.counted = queue.playing;
    this.player.hold(queue);
  }

  /**
   * Join the channel and play to it, going on with the songs of before a restart.
   * @returns Why the bot is not in the channel, if it is not.
   */
  async join(channel: VoiceBasedChannel): Promise<string | undefined> {
    const problem = await this.connection.connect(channel);
    if (problem) return problem;
    this.connection.subcribe = this.player;
    // Not waited for: reading up to a time of a long song takes a while
    void this.player.resume();
  }

  /** What to save, undefined when there is nothing to play. */
  get saved(): SavedQueue | undefined {
    const { current: playing, position = 0, isLooping: looping, list } = this.player;
    if (!playing && list.length === 0) return undefined;
    return { playing, position: Math.floor(position), looping, songs: list.map(({ id: _, ...info }) => info) };
  }

  /**
   * Stop the player, clear its queue and leave the voice channel.
   */
  leave() {
    this.player.close();
    this.connection.leave();
  }
}

/** A song as shown outside the player. */
function song({ url, title, length, picture }: AudioInfo) {
  // YouTube gives the length as text in some replies
  return { url, title, length: Number(length) || undefined, picture };
}

/**
 * Keeps one music session per guild, so the guilds
 * never share a queue or a voice connection.
 */
class MusicManager {
  private static readonly sessions = new Map<string, GuildMusic>();
  private static readonly logger = new Logger("MSC");
  private static store?: QueueStore;
  /** Where the songs played are counted from now on. */
  static history?: PlayStore;
  /** Gives the songs played after the end of a queue. */
  static autoplay?: SongPicker;
  private static timer?: NodeJS.Timeout;
  /** What the store has of each guild, to write only what changed. */
  private static readonly written = new Map<string, { state: string; position: number }>();

  /**
   * Take back the queues of before the restart, and save them from now on.
   * @param store Undefined to save them no more.
   */
  static keep(store?: QueueStore) {
    clearInterval(this.timer);
    this.written.clear();
    this.store = store;
    if (!store) return;
    for (const [guildId, queue] of store.all()) {
      this.get(guildId).hold(queue);
      // Known to be there, so it is deleted if the music stops before the first save
      this.written.set(guildId, { state: "", position: 0 });
    }
    this.timer = setInterval(() => this.save(), SAVE_TIME).unref();
  }

  /** Save the queues that changed. */
  static save() {
    for (const [guildId, session] of this.sessions) this.write(guildId, session.saved);
  }

  private static count(guildId: string, song: AudioInfo) {
    try {
      this.history?.add(guildId, song, Date.now());
    } catch (error) {
      // The music goes on without its history
      this.logger.error(error, `Cannot save the song played in the guild ${guildId}`);
    }
  }

  private static pick(guildId: string) {
    try {
      return this.autoplay?.pick(guildId);
    } catch (error) {
      // Thrown from an event of the player, it would stop the bot
      this.logger.error(error, `Cannot choose a song to go on with in the guild ${guildId}`);
    }
  }

  private static write(guildId: string, queue?: SavedQueue) {
    try {
      if (this.store) this.writeTo(this.store, guildId, queue);
    } catch (error) {
      this.logger.error(error, `Cannot save the queue of the guild ${guildId}`);
    }
  }

  private static writeTo(store: QueueStore, guildId: string, queue?: SavedQueue) {
    const written = this.written.get(guildId);
    if (!queue) {
      if (written) store.delete(guildId);
      this.written.delete(guildId);
      return;
    }
    const { position, ...rest } = queue;
    const state = JSON.stringify(rest);
    if (written?.state !== state) store.save(guildId, queue);
    else if (written.position !== position) store.move(guildId, position);
    this.written.set(guildId, { state, position });
  }

  /**
   * Get the session of the guild, creating it if there is none.
   * @param guildId The guild id.
   */
  static get(guildId: string): GuildMusic {
    let session = this.sessions.get(guildId);
    if (!session) {
      session = new GuildMusic((song) => this.count(guildId, song), () => this.pick(guildId));
      this.sessions.set(guildId, session);
    }
    return session;
  }

  /**
   * Get the session of the guild without creating one.
   * @param guildId The guild id.
   */
  static find(guildId: string): GuildMusic | undefined {
    return this.sessions.get(guildId);
  }

  /**
   * Leave the voice channel of the guild and remove its session.
   * @param guildId The guild id.
   */
  static destroy(guildId: string) {
    this.sessions.get(guildId)?.leave();
    this.sessions.delete(guildId);
    this.write(guildId, undefined);
  }

  /**
   * What the player of the guild does now, if it has one.
   */
  static state(guildId: string) {
    const session = this.sessions.get(guildId);
    if (!session) return undefined;
    const { player } = session;
    return {
      connected: session.connection.connected,
      voiceChannelId: session.connection.channelId,
      playing: player.current && song(player.current),
      position: player.position === undefined ? undefined : Math.floor(player.position),
      paused: player.isPaused,
      looping: player.isLooping,
      queue: player.list.map((info) => ({ ...song(info), id: info.id })),
      updatesChannelId: session.updater.channelId,
    };
  }
}

export { MusicManager, QueueStore, SavedQueue };
