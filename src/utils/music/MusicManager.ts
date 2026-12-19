import { Updater } from "../Updater";
import { Connection } from "./Connection";
import { Player } from "./Player";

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
    this.player.stop();
    this.player.unloop();
    this.connection.leave();
  }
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
      playing: player.current,
      paused: player.isPaused,
      looping: player.isLooping,
      queue: player.list.slice(0, 10),
      queueLength: player.list.length,
      updatesChannelId: session.updater.channelId,
    };
  }
}

export { GuildMusic, MusicManager };
