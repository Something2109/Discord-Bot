import {
  AudioPlayer,
  createAudioResource,
  StreamType,
  AudioPlayerStatus as Status,
  AudioPlayerState as State,
  AudioPlayerError as Error,
} from "@discordjs/voice";
import { Updater } from "../Updater";
import { Youtube } from "./Youtube";
import { Logger } from "../Logger";

type AudioInfo = {
  url: string;
  length?: number;
  title: string;
};

/**
 * The audio player of a guild, playing the songs of its queue.
 */
class Player extends AudioPlayer {
  private looping: boolean;
  private playing?: AudioInfo;
  /** The song whose audio is loading. */
  private starting?: AudioInfo;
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
    try {
      const { stream, opus } = await this.audioDownloader.source(song.url);
      if (this.starting !== song) {
        stream.on("error", () => {});
        stream.destroy();
        return;
      }
      this.starting = undefined;
      super.play(
        createAudioResource(stream, {
          inputType: opus ? StreamType.WebmOpus : StreamType.Arbitrary,
        })
      );
    } catch (error) {
      if (this.starting !== song) return;
      // Like a missing FFmpeg: thrown from a state event, it would stop the bot.
      // The song is dropped and the rest of the queue waits for the next one.
      this.starting = undefined;
      this.onError(error as Error);
      this.playing = undefined;
    }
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
      const NewAudio = await this.audioDownloader.get(str);
      if (NewAudio) {
        this.queue = this.queue.concat(NewAudio);
        if (!this.playing) {
          this.playing = this.queue.shift();
          this.play();
        }
      }
      this.logger.log(`Added ${NewAudio.length} songs to the player queue`);
      return NewAudio;
    } catch (error) {
      this.logger.error(error, `Cannot add ${str} to the player queue`);
      throw error;
    }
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
    super.stop();
    // Skipped while loading: the player is idle, so no event moves on
    if (this.starting) {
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

    this.logger.log(`Stopped the player`);
    return super.stop(true);
  }

  /**
   * The song playing, if any.
   */
  public get current(): AudioInfo | undefined {
    return this.playing;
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
