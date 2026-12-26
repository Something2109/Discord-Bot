import type { Readable } from "node:stream";

/** A song of the queue: its source is found again from its link. */
type AudioInfo = {
  url: string;
  /** In seconds. */
  length?: number;
  title: string;
  /** The address of its cover, when the link does not tell it like the one of a YouTube video does. */
  picture?: string;
  /** The id of the Discord user who asked for it. */
  by?: string;
};

/** The audio of a song, and if it is WebM with Opus, which Discord plays as it is. */
type Audio = { stream: Readable; opus: boolean };

/**
 * Where songs come from, like YouTube or SoundCloud. The player knows only this.
 */
interface MusicSource {
  /** Shown to the users, like "YouTube". */
  readonly name: string;
  /** True if the link is of this source. */
  handles(link: string): boolean;
  /**
   * The songs of a link of this source: one, or those of a playlist.
   * @throws When the source cannot be reached or the songs are not available.
   */
  find(link: string): Promise<AudioInfo[]>;
  /**
   * The audio of a song of this source, from a second of it when given.
   * @throws When the audio cannot be loaded.
   */
  stream(song: AudioInfo, startSeconds?: number): Promise<Audio>;
  /** The songs found for words, for the source the words go to. */
  search?(words: string): Promise<AudioInfo[]>;
}

export { Audio, AudioInfo, MusicSource };
