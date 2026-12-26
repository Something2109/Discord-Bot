import { Updater } from "../Updater";
import { Connection } from "./Connection";
import { Player } from "./Player";
import { AudioInfo } from "./sources/MusicSource";

/**
 * The music state of one guild: its own player queue,
 * voice connection and the channel to send updates to.
 */
class GuildMusic {
  readonly player: Player;
  readonly connection: Connection;
  readonly updater: Updater;

  constructor() {
    this.player = new Player();
    this.connection = new Connection();
    this.updater = new Updater("Music Player");
    this.player.updater = this.updater;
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
function song({ url, title, length }: AudioInfo) {
  // YouTube gives the length as text in some replies
  return { url, title, length: Number(length) || undefined };
}

/**
 * Keeps one music session per guild, so the guilds
 * never share a queue or a voice connection.
 */
class MusicManager {
  private static readonly sessions = new Map<string, GuildMusic>();

  /**
   * Get the session of the guild, creating it if there is none.
   * @param guildId The guild id.
   */
  static get(guildId: string): GuildMusic {
    let session = this.sessions.get(guildId);
    if (!session) {
      session = new GuildMusic();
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

export { MusicManager };
