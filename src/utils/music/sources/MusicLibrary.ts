import { FileSource } from "./FileSource";
import { Audio, AudioInfo, MusicSource } from "./MusicSource";
import { SoundcloudSource } from "./SoundcloudSource";
import { YoutubeSource } from "./YoutubeSource";

/**
 * Every source of songs: a link goes to its source, words to the one that searches.
 */
class MusicLibrary {
  constructor(private readonly sources: MusicSource[]) {}

  /** The source of the link, if any. */
  sourceOf(link: string): MusicSource | undefined {
    return this.sources.find((source) => source.handles(link));
  }

  /**
   * The songs of a link, or found for words.
   * @throws When the source cannot be reached or the songs are not available.
   */
  async find(text: string): Promise<AudioInfo[]> {
    const source = this.sourceOf(text);
    if (source) return source.find(text);

    // A link no source takes is searched like words, as people paste titles too
    const search = this.sources.find((source) => source.search);
    if (!search?.search) throw new Error("No source can search for words");
    return search.search(text);
  }

  /**
   * The audio of a song, from its source.
   * @throws When no source takes its link any more, or the audio cannot be loaded.
   */
  async stream(song: AudioInfo, startSeconds?: number): Promise<Audio> {
    const source = this.sourceOf(song.url);
    if (!source) throw new Error(`No source plays ${song.url}`);
    return source.stream(song, startSeconds);
  }
}

/** The sources of the bot, the first that searches taking the words. */
const musicLibrary = new MusicLibrary([new YoutubeSource(), new SoundcloudSource(), new FileSource()]);

export { MusicLibrary, musicLibrary };
