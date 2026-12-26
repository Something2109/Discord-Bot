import {
  AudioPlayer,
  AudioPlayerError,
  AudioResource,
  AudioPlayerStatus as Status,
  AudioPlayerState as State,
} from "@discordjs/voice";
import { Updater } from "../Updater";
import { Logger } from "../Logger";
import { drop, firstPacket, resourceOf } from "./audio";
import { MusicLibrary, musicLibrary } from "./sources/MusicLibrary";
import type { SavedQueue } from "./MusicManager";
import { AudioInfo } from "./sources/MusicSource";
import { formatTime } from "./time";

/** What the player uses of the sources of songs, faked in the tests. */
type Library = Pick<MusicLibrary, "find" | "stream">;

/** A song failing sooner than this counts as one that could not be played, in milliseconds. */
const PLAYED_TIME = 5000;

/** Songs failing to load in a row before the queue waits, like when YouTube cannot be reached. */
const MAX_FAILURES = 3;

/** A song waiting in the queue. The id finds it after the queue moved, as a link can be there twice. */
type QueuedSong = AudioInfo & { id: number };

/** From the time, so a menu left from the last run of the bot never names a song of this one. */
let nextId = Date.now();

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
  /** Where the song kept from before a restart goes on, in seconds, until its audio is there. */
  private heldAt?: number;
  /** Where the audio playing starts in the song, in seconds. */
  private offset = 0;
  /** True until the audio of a seek plays: the song was announced already. */
  private silent = false;
  /** True until the song skipped ends, so the loop does not play it again. */
  private skipping = false;
  /** How many songs in a row could not be loaded. */
  private failures = 0;
  /** The audio of the song failed, so its end is not a success. */
  private errored = false;
  /** The bot left: nothing plays any more, not even what is still searched. */
  private closed = false;
  private queue: QueuedSong[];
  /** Gives the song to go on with when the queue ends, if any. */
  public refill?: () => AudioInfo | undefined;
  /** Replaced in the tests, to fail like without FFmpeg. */
  private resource = resourceOf;
  private updateSender?: Updater;
  private logger: Logger;

  constructor(private library: Library = musicLibrary) {
    super();

    this.on("stateChange", this.onStageChange)
      .on("error", this.onAudioError)
      .on(Status.Idle, this.onIdle)
      .on(Status.Playing, this.onPlaying);
    this.looping = false;
    this.playing = undefined;
    this.queue = [];
    this.logger = new Logger("PLR");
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

  /** The audio failed after it was there, like a refused download, whose stream only fails once read. */
  private onAudioError(error: AudioPlayerError) {
    this.errored = true;
    this.failures = error.resource.playbackDuration < PLAYED_TIME ? this.failures + 1 : 0;
    this.onError(error);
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
    if (!this.errored) this.failures = 0;
    this.errored = false;
    if (this.failures >= MAX_FAILURES) {
      this.failures = 0;
      this.skipping = false;
      this.playing = undefined;
      return;
    }
    // Nothing was playing if it was stopped: only a song that ends goes on by itself
    if (!this.looping || this.skipping) this.playing = this.queue.shift() ?? (this.playing && this.refill?.());
    this.skipping = false;
    this.play();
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
    this.heldAt = undefined;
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
      audio = await this.library.stream(song);
    } catch (error) {
      if (this.starting !== song) return;
      this.failed(error as Error);
      // Only this video may be gone: the rest of the queue goes on
      if (++this.failures < MAX_FAILURES) this.playing = this.queue.shift() ?? this.refill?.();
      if (this.playing) this.play();
      else this.failures = 0;
      return;
    }

    if (this.starting !== song) {
      drop(audio.stream);
      return;
    }
    try {
      const resource = this.resource(audio.stream, audio.opus);
      this.starting = undefined;
      this.playResource(resource);
    } catch (error) {
      // Like a missing FFmpeg: thrown from a state event, it would stop the bot.
      // It fails for the other songs too, so the rest of the queue waits.
      drop(audio.stream);
      this.failed(error as Error);
    }
  }

  /** Tell why the song could not start, and drop it. */
  private failed(error: Error) {
    this.starting = undefined;
    this.onError(error);
    this.playing = undefined;
  }

  /** Play the audio, of a seek if it starts at a time of the song. */
  private playResource(resource: AudioResource, seekedTo?: number) {
    this.offset = seekedTo ?? 0;
    this.silent = seekedTo !== undefined && this.heldAt === undefined;
    super.play(resource);
  }

  /**
   * Play the current song from another time. The old audio plays until
   * the new one is there, so a failed seek leaves the song as it was.
   * @throws Why the song cannot be played from there.
   */
  public async seek(seconds: number): Promise<void> {
    const song = this.playing;
    if (!song) throw new Error("there's no song playing");
    if (this.isHeld) throw new Error("the bot is not in a voice channel");
    if (this.starting) throw new Error("the song is still loading");
    // YouTube gives the length as text in some replies
    const length = Number(song.length);
    if (length && seconds >= length) throw new Error(`the song is ${formatTime(length)} long`);
    await this.playFrom(song, seconds);
  }

  /** @throws Why the song cannot be played from there, or that something else was asked since. */
  private async playFrom(song: AudioInfo, seconds: number) {
    const seeking = {};
    this.seeking = seeking;
    const { stream, opus } = await this.library.stream(song, seconds);
    let resource: AudioResource | undefined;
    try {
      resource = this.resource(stream, opus);
      await firstPacket(resource);
      if (this.seeking !== seeking) throw new Error("the song changed or was paused while the audio was loading");
      this.starting = undefined;
      this.playResource(resource, seconds);
    } catch (error) {
      drop(stream, resource?.playStream);
      throw error;
    }
    this.seeking = undefined;
    this.heldAt = undefined;
    this.logger.log(`Playing ${song.title} from ${formatTime(seconds)}`);
  }

  /**
   * Take the songs kept from before a restart, without playing them until resume.
   */
  public hold({ playing, songs, position, looping }: SavedQueue) {
    this.queue = songs.map((song) => ({ ...song, id: nextId++ }));
    this.playing = playing ?? this.queue.shift();
    // Like a song still loading, so skipping it moves on
    this.starting = this.playing;
    this.heldAt = this.playing && position;
    this.looping = looping;
  }

  /** True while the songs of before a restart wait for the bot to join a channel. */
  private get isHeld() {
    return this.heldAt !== undefined && !this.seeking;
  }

  /** Play the song held from where it was, or from its start if that fails. */
  public async resume(): Promise<void> {
    const song = this.starting;
    if (!song || !this.isHeld) return;
    if (this.heldAt) {
      try {
        return await this.playFrom(song, this.heldAt);
      } catch (error) {
        // Skipped or stopped meanwhile
        if (this.starting !== song) return;
        this.logger.error(error, `Cannot go on with ${song.title}, playing it from the start`);
      }
    }
    this.play();
  }

  /**
   * Add the songs of a link, or found for words, to the queue.
   * @param str A link of a source of songs, or words to search.
   * @param by The id of the Discord user who asked for them.
   * @returns The Audio info of the songs added to the queue, empty if none is found.
   * @throws When the songs cannot be fetched, like when the source cannot be reached.
   */
  public async add(str: string, by?: string): Promise<AudioInfo[]> {
    try {
      const songs = await this.find(str);
      this.enqueue(songs, by);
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
    return this.library.find(text);
  }

  /**
   * Add songs at the end of the queue, and play the first if nothing plays.
   * @throws When the bot left while the songs were searched.
   */
  public enqueue(songs: AudioInfo[], by?: string) {
    if (this.closed) throw new Error("the bot left the voice channel");
    this.queue = this.queue.concat(songs.map((song) => ({ ...song, ...(by && { by }), id: nextId++ })));
    if (!this.playing) {
      this.playing = this.queue.shift();
      this.play();
    }
    this.logger.log(`Added ${songs.length} songs to the player queue`);
  }

  /** Where the song with this id is in the queue now, from 1, undefined once it left. */
  public positionOf(id: number): number | undefined {
    return this.queue.findIndex((song) => song.id === id) + 1 || undefined;
  }

  /**
   * Remove songs from the queue.
   * @param position The position of the first element to be removed.
   * @param number The number of the song in the queue.
   * @returns the audio info of the song removed from the queue or undefined.
   */
  public remove(position: number, number: number | null): AudioInfo[] {
    // Counted from the end by splice
    if (position < 1) return [];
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

  /** @returns True too for a song held that is loading, as it goes on by itself. */
  public unpause(): boolean {
    return super.unpause() || (this.heldAt !== undefined && !this.isHeld);
  }

  /** Pause the song. A seek still loading is dropped, as it would resume it. */
  public pause(interpolateSilence?: boolean): boolean {
    const paused = super.pause(interpolateSilence);
    if (paused) this.seeking = undefined;
    return paused;
  }

  /**
   * Skip the playing song and next song in the queue. A loop goes on with the song after them.
   * @param number The number of the song to be skipped.
   * @returns The audio info of the skipped song.
   */
  public skip(number: number | null): AudioInfo[] {
    const result = [];
    if (this.playing) {
      result.push(this.playing);
      if (number && number > 1) {
        result.push(...this.remove(1, number - 1));
      }
    }
    this.seeking = undefined;
    const loading = this.starting !== undefined;
    this.skipping = true;
    // Only a playing player plays the silence it would end the song with
    const ending = super.stop(this.state.status !== Status.Playing);
    // Skipped while loading: the player is idle, so no event moves on
    if (loading) {
      this.starting = undefined;
      this.onIdle();
    } else if (!ending) {
      this.skipping = false;
    }

    this.logger.log(`Skipped ${result.length} songs from playing`);
    return result;
  }

  /**
   * Stop the player from continue playing.
   */
  public stop() {
    this.clearqueue();
    this.looping = false;
    this.playing = undefined;
    this.starting = undefined;
    this.seeking = undefined;
    this.heldAt = undefined;

    this.logger.log(`Stopped the player`);
    return super.stop(true);
  }

  /** Stop for good, when the bot leaves. */
  public close() {
    this.closed = true;
    this.stop();
  }

  /**
   * The song playing, if any.
   */
  public get current(): AudioInfo | undefined {
    return this.playing;
  }

  /** How far the song playing is, in seconds. */
  public get position(): number | undefined {
    if (this.heldAt !== undefined) return this.heldAt;
    if (!this.playing || this.state.status === Status.Idle) return undefined;
    return this.offset + this.state.resource.playbackDuration / 1000;
  }

  public get isLooping() {
    return this.looping;
  }

  public get isPaused() {
    return (
      this.isHeld ||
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
    this.logger.log(`Started looping mode`);
    return this.playing ? [this.playing] : [];
  }

  /**
   * Make the player stops playing loop.
   * @returns The audio info of the current song.
   */
  unloop(): AudioInfo[] {
    this.looping = false;
    this.logger.log(`Stopped looping mode`);
    return this.playing ? [this.playing] : [];
  }
}

export { Player };
