import {
  AudioPlayer,
  PlayerSubscription,
  VoiceConnection,
  VoiceConnectionState as State,
  VoiceConnectionStatus as Status,
  entersState,
  getVoiceConnection,
  joinVoiceChannel,
} from "@discordjs/voice";
import { PermissionFlagsBits, VoiceBasedChannel } from "discord.js";
import { Logger } from "../Logger";

/** How long Discord has to let the bot in. */
const READY_TIME = 15_000;

/**
 * Why the bot cannot join the channel, if it cannot: Discord ignores the request without saying so.
 */
function joinProblem(channel: VoiceBasedChannel): string | undefined {
  const me = channel.guild.members.me;
  const allowed = me ? channel.permissionsFor(me) : null;
  const missing = [
    [PermissionFlagsBits.ViewChannel, "View Channel"],
    [PermissionFlagsBits.Connect, "Connect"],
    [PermissionFlagsBits.Speak, "Speak"],
  ].filter(([permission]) => !allowed?.has(permission as bigint)).map(([, name]) => name);
  if (missing.length) return `I have no permission to ${missing.join(", ")} in <#${channel.id}>`;
  if (channel.full && !allowed?.has(PermissionFlagsBits.MoveMembers)) return `<#${channel.id}> is full`;
}

/**
 * The voice connection of a guild, playing the audio of its player.
 */
class Connection {
  private connection: VoiceConnection | undefined;
  private subscription: PlayerSubscription | undefined;
  private logger: Logger;

  /** @param readyTime How long Discord has to let the bot in, shorter in the tests. */
  constructor(private readonly readyTime = READY_TIME) {
    this.logger = new Logger("VOI");
  }

  /**
   * Create a connection to the voice channer the user is in.
   * @param channel The channel the user is in.
   */
  private joinVoice(channel: VoiceBasedChannel) {
    const connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: channel.guildId,
      adapterCreator: channel.guild.voiceAdapterCreator,
    });
    connection.on("error", (error) => this.onError(connection, error));
    connection.on("stateChange", this.onStageChange.bind(this));
    connection.on(Status.Disconnected, () => this.onDisconnected(connection));
    this.connection = connection;
    return connection;
  }

  /**
   * Function executed when connection stage changes.
   * @param oldState The old state of the connection.
   * @param newState The new state of the connection.
   */
  private onStageChange(oldState: State, newState: State) {
    this.logger.log(
      `Connection transitioned from ${oldState.status} to ${newState.status}`
    );
  }

  /**
   * Function executed when connection is disconnected.
   */
  private async onDisconnected(connection: VoiceConnection) {
    try {
      await Promise.race([
        entersState(connection, Status.Signalling, 5_000),
        entersState(connection, Status.Connecting, 5_000),
      ]);
    } catch (error) {
      this.logger.error(error);
      this.leaveIf(connection);
    }
  }

  private onError(connection: VoiceConnection, error: Error) {
    this.logger.error(error);
    this.leaveIf(connection);
  }

  /** Leave unless the bot joined another channel since. */
  private leaveIf(connection: VoiceConnection) {
    if (this.connection === connection) this.leave();
  }

  /**
   * True if there is a voice connection.
   */
  public get connected() {
    return this.connection !== undefined;
  }

  /** The voice channel of the connection, if any. */
  public get channelId() {
    return this.connection?.joinConfig.channelId ?? undefined;
  }

  /**
   * Subcribe an audio player to let it play resources.
   */
  public set subcribe(player: AudioPlayer) {
    this.subscription = this.connection?.subscribe(player);
  }

  /**
   * Join the channel, leaving the one the bot is in, and wait until Discord lets it in.
   * @returns Why the bot is not in the channel, if it is not.
   */
  public async connect(channel: VoiceBasedChannel): Promise<string | undefined> {
    const problem = joinProblem(channel);
    if (problem) return problem;

    // Discord destroys it by itself, like when the bot is kicked
    if (this.connection?.state.status === Status.Destroyed) this.connection = undefined;
    let connection = this.connection ?? getVoiceConnection(channel.guildId);
    if (!connection) {
      connection = this.joinVoice(channel);
    } else if (channel.id !== connection.joinConfig.channelId) {
      this.subscription?.unsubscribe();
      connection.destroy();
      connection = this.joinVoice(channel);
    }
    this.connection = connection;

    try {
      await entersState(connection, Status.Ready, this.readyTime);
    } catch (error) {
      if (this.connection && this.connection !== connection) {
        return `The bot was sent to another voice channel than <#${channel.id}>`;
      }
      // A connection that never gets ready would be taken for one that plays
      this.logger.error(error, `Discord did not let the bot into ${channel.name}`);
      this.leaveIf(connection);
      return `Cannot connect to <#${channel.id}>: Discord did not let the bot in, check its permissions there`;
    }
    this.logger.log(`Connected to ${channel.name}`);
  }

  /**
   * Disconnect the connection to the current voice channel.
   * Clear the player queue.
   * @returns The reply string.
   */
  public leave() {
    this.subscription?.player.stop();

    this.subscription?.unsubscribe();
    this.subscription = undefined;

    const { connection } = this;
    this.connection = undefined;
    // Destroying it twice throws
    if (connection && connection.state.status !== Status.Destroyed) connection.destroy();

    this.logger.log("Left the current voice channel");
  }
}

export { Connection };
