import {
  AudioPlayer,
  AudioResource,
  createAudioResource,
  StreamType,
  AudioPlayerStatus as Status,
  AudioPlayerState as State,
} from "@discordjs/voice";
import { once } from "node:events";
import { Readable } from "node:stream";
import { Updater } from "../Updater";
import { Youtube } from "./Youtube";
import { Logger } from "../Logger";
import { formatTime } from "./time";

type AudioInfo = {
  url: string;
  length?: number;
  title: string;
};

/** Songs failing to load in a row before the queue waits, like when YouTube cannot be reached. */
const MAX_FAILURES = 3;

/**
 * The audio player of a guild, playing the songs of its queue.
 */
class Player extends AudioPlayer {
  private looping: boolean;
  private playing?: AudioInfo;
  /** The song whose audio is loading. */
  private starting?: AudioInfo;
  /** The seek whose audio is loading, a new object for each one. */
  private seeking?: object;
  /** Where the audio playing starts in the song, in seconds. */
  private offset = 0;
  /** True until the audio of a seek plays: the song was announced already. */
  private silent = false;
  /** How many songs in a row could not be loaded. */
  private failures = 0;
  private queue: Array<AudioInfo>;
  private updateSender?: Updater;
  private logger: Logger;
  private audioDownloader: Youtube;

  constructor() {
    super();

    this.on("stateChange", this.onStageChange)
      .on("error", this.onError)
      .on(Status.Idle, this.onIdle)
      .on(Status.Playing, this.onPlaying);
    this.looping = false;
    this.playing = undefined;
    this.queue = new Array<AudioInfo>();
    this.logger = new Logger("PLR");
    this.audioDownloader = new Youtube();
  }

  set updater(updater: Updater) {
    this.updateSender = updater;
  }

  /**
   * Function executed when player state changes.
   * @param oldState The old state of the player.
   * @param newState The new state of the player.
   */
  private onStageChange(oldState: State, newState: State) {
    this.logger.log(
      `Player transitioned from ${oldState.status} to ${newState.status}`
    );
  }

  /**
   * Function executed when error happened.
   * @param error the player error.
   */
  private onError(error: Error) {
    this.logger.error(error);
    this.updateSender?.send({
      description: `Error when playing ${this.playing?.title}: ${error.message}`,
    });
  }

  /**
   * Function executed when the player changes to idle state.
   */
  private onIdle() {
    if (this.looping) {
      this.play();
    } else {
      this.playing = this.queue.shift();
      this.play();
    }
  }

  /**
   * Function executed when the player changes to playing state.
   * @param oldState The state before, to skip a song resumed after a pause.
   */
  private onPlaying(oldState: State) {
    if (
      oldState.status === Status.Paused ||
      oldState.status === Status.AutoPaused
    ) {
      return;
    }
    if (this.silent) {
      this.silent = false;
      return;
    }
    const message = `Playing ${this.playing?.title}`;
    this.updateSender?.send({
      description: message,
      url: this.playing?.url,
      buttons: [
        { label: "⏸ Pause", command: "music pause" },
        { label: "⏭ Skip", command: "music skip" },
        { label: "⏹ Stop", command: "music stop", style: "danger" },
        { label: "🎛 Panel", command: "music panel" },
      ],
    });
    this.logger.log(message);
  }

  /**
   * Play the song saved in the #playing field.
   */
  public play() {
    this.seeking = undefined;
    const song = this.playing;
    if (!song) return;
    this.starting = song;
    this.start(song);
  }

  /**
   * Load the audio of the song and play it. Skipped or stopped while loading,
   * the song is left alone.
   */
  private async start(song: AudioInfo) {
    let audio;
    try {
      audio = await this.audioDownloader.source(song.url);
    } catch (error) {
      if (this.starting !== song) return;
      this.failed(error as Error);
      // Only this video may be gone: the rest of the queue goes on
      if (++this.failures < MAX_FAILURES && this.queue.length > 0) {
        this.playing = this.queue.shift();
        this.play();
      } else {
        this.failures = 0;
      }
      return;
    }

    if (this.starting !== song) {
      this.drop(audio.stream);
      return;
    }
    this.failures = 0;
    try {
      const resource = this.resource(audio.stream, audio.opus);
      this.starting = undefined;
      this.playResource(resource);
    } catch (error) {
      // Like a missing FFmpeg: thrown from a state event, it would stop the bot.
      // It fails for the other songs too, so the rest of the queue waits.
      this.drop(audio.stream);
      this.failed(error as Error);
    }
  }

  /** Tell why the song could not start, and drop it. */
  private failed(error: Error) {
    this.starting = undefined;
    this.onError(error);
    this.playing = undefined;
  }

  /** @throws When the audio needs FFmpeg and there is none. */
  private resource(stream: Readable, opus: boolean) {
    return createAudioResource(stream, {
      inputType: opus ? StreamType.WebmOpus : StreamType.Arbitrary,
    });
  }

  /** Play the audio, of a seek if it starts at a time of the song. */
  private playResource(resource: AudioResource, seekedTo?: number) {
    this.offset = seekedTo ?? 0;
    this.silent = seekedTo !== undefined;
    super.play(resource);
  }

  private drop(...streams: (Readable | undefined)[]) {
    for (const stream of streams) {
      stream?.on("error", () => {});
      stream?.destroy();
    }
  }

  /**
   * Play the current song from another time. The old audio plays until
   * the new one is there, so a failed seek leaves the song as it was.
   * @throws Why the song cannot be played from there.
   */
  public async seek(seconds: number): Promise<void> {
    const song = this.playing;
    if (!song) throw new Error("there's no song playing");
    if (this.starting) throw new Error("the song is still loading");
    // YouTube gives the length as text in some replies
    const length = Number(song.length);
    if (length && seconds >= length) throw new Error(`the song is ${formatTime(length)} long`);

    const seeking = {};
    this.seeking = seeking;
    const { stream, opus } = await this.audioDownloader.source(song.url, seconds);
    let resource: AudioResource | undefined;
    try {
      resource = this.resource(stream, opus);
      // The header of the file comes before the audio is asked for, so only
      // the first packet to play tells that the seek worked
      await once(resource.playStream, "readable");
      if (this.seeking !== seeking) throw new Error("the song changed or was paused while the audio was loading");
      this.playResource(resource, seconds);
    } catch (error) {
      this.drop(stream, resource?.playStream);
      throw error;
    }
    this.seeking = undefined;
    this.logger.log(`Playing ${song.title} from ${formatTime(seconds)}`);
  }

  /**
   * Add a song to the player queue.
   * @param url The link of the Youtube song.
   * @param title The title to represent in the list.
   * @param length The length of the song to allocate the buffer.
   * @param channel The channel of the sent request to send update.
   * @returns The Audio info of the songs added to the queue, empty if none is found.
   * @throws When the songs cannot be fetched, like a YouTube API error.
   */
  public async add(str: string): Promise<AudioInfo[]> {
    try {
      const songs = await this.find(str);
      this.enqueue(songs);
      return songs;
    } catch (error) {
      this.logger.error(error, `Cannot add ${str} to the player queue`);
      throw error;
    }
  }

  /**
   * The songs of a link or keywords, without playing them.
   * @throws When the songs cannot be fetched.
   */
  public find(text: string): Promise<AudioInfo[]> {
    return this.audioDownloader.get(text);
  }

  /** Add songs at the end of the queue, and play the first if nothing plays. */
  public enqueue(songs: AudioInfo[]) {
    this.queue = this.queue.concat(songs);
    if (!this.playing) {
      this.playing = this.queue.shift();
      this.play();
    }
    this.logger.log(`Added ${songs.length} songs to the player queue`);
  }

  /**
   * Remove songs from the queue.
   * @param position The position of the first element to be removed.
   * @param number The number of the song in the queue.
   * @returns the audio info of the song removed from the queue or undefined.
   */
  public remove(position: number, number: number | null): AudioInfo[] {
    if (!number || number < 1) {
      number = 1;
    }
    let removed = this.queue.splice(position - 1, number);

    this.logger.log(`Removed ${removed.length} from the player queue`);
    return removed;
  }

  /**
   * Put the songs of the queue in a random order, leaving the song playing.
   * @returns How many songs were shuffled.
   */
  public shuffle(): number {
    const songs = [...this.queue];
    for (let i = songs.length - 1; i > 0; i--) {
      const other = Math.floor(Math.random() * (i + 1));
      [songs[i], songs[other]] = [songs[other], songs[i]];
    }
    this.queue = songs;

    this.logger.log(`Shuffled ${songs.length} songs of the player queue`);
    return songs.length;
  }

  /** Pause the song. A seek still loading is dropped, as it would resume it. */
  public pause(interpolateSilence?: boolean): boolean {
    const paused = super.pause(interpolateSilence);
    if (paused) this.seeking = undefined;
    return paused;
  }

  /**
   * Skip the playing song and next song in the queue.
   * @param number The number of the song to be skipped.
   * @returns The audio info of the skipped song.
   */
  public skip(number: number | null): AudioInfo[] {
    const result = [];
    if (this.playing) {
      result.push(this.playing);
      if (number) {
        result.push(...this.remove(1, number - 1));
      }
    }
    this.seeking = undefined;
    const loading = this.starting !== undefined;
    // A paused player never plays the silence it would end the song with
    super.stop(this.isPaused);
    // Skipped while loading: the player is idle, so no event moves on
    if (loading) {
      this.starting = undefined;
      this.onIdle();
    }

    this.logger.log(`Skipped ${result.length} songs from playing`);
    return result;
  }

  /**
   * Stop the player from continue playing.
   */
  public stop() {
    this.clearqueue();
    this.playing = undefined;
    this.starting = undefined;
    this.seeking = undefined;

    this.logger.log(`Stopped the player`);
    return super.stop(true);
  }

  /**
   * The song playing, if any.
   */
  public get current(): AudioInfo | undefined {
    return this.playing;
  }

  /** How far the song playing is, in seconds. */
  public get position(): number | undefined {
    if (!this.playing || this.state.status === Status.Idle) return undefined;
    return this.offset + this.state.resource.playbackDuration / 1000;
  }

  public get isLooping() {
    return this.looping;
  }

  public get isPaused() {
    return (
      this.state.status === Status.Paused ||
      this.state.status === Status.AutoPaused
    );
  }

  /**
   * Get a list of the songs in the queue.
   * @returns The audio info array of the songs in the queue.
   */
  public get list() {
    return this.queue;
  }

  /**
   * Clear the player queue.
   * @returns The old queue.
   */
  public clearqueue() {
    const oldQueue = this.queue;
    this.queue = [];

    this.logger.log(`cleared the player queue`);
    return oldQueue;
  }

  /**
   * Make the player starts playing loop.
   * @returns The audio info of the current (loop) song.
   */
  loop(): AudioInfo[] {
    this.looping = true;

    const result = [];
    if (this.playing) {
      result.push(this.playing);
    }

    this.logger.log(`Started looping mode`);
    return result;
  }

  /**
   * Make the player stops playing loop.
   * @returns The audio info of the current song.
   */
  unloop(): AudioInfo[] {
    this.looping = false;

    const result = [];
    if (this.playing) {
      result.push(this.playing);
    }

    this.logger.log(`Stopped looping mode`);
    return result;
  }
}

export { Player, AudioInfo };
