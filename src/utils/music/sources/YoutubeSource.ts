import { FormatCriteria, Quality, Ytdl, VideoSummary } from "@distube/ytdl-core";
import fs from "fs";
import { Logger } from "../../Logger";
import { Audio, AudioInfo, MusicSource } from "./MusicSource";

const COOKIE_FILE = "youtube.cookie.json";
/** The most songs taken from a playlist. */
const PLAYLIST_LIMIT = 100;

const logger = new Logger("YTB");
let shared: Ytdl | undefined;

/**
 * One session for every player, as YouTube remembers the visitor.
 * A signed in cookie (the json export of the browser) is read if the file exists.
 */
function client() {
  shared ??= new Ytdl({ cookie: readCookie(COOKIE_FILE) });
  return shared;
}

/**
 * The cookie of the json export of the browser, undefined without a good one: a broken file would
 * otherwise fail every song.
 */
function readCookie(file: string): string | undefined {
  if (!fs.existsSync(file)) return undefined;
  try {
    const cookies: unknown = JSON.parse(fs.readFileSync(file, "utf-8"));
    const valid =
      Array.isArray(cookies) &&
      cookies.length > 0 &&
      cookies.every((cookie) => typeof cookie?.name === "string" && typeof cookie?.value === "string");
    if (!valid) throw new Error("it is not a list of cookies with a name and a value");
    return (cookies as { name: string; value: string }[]).map(({ name, value }) => `${name}=${value}`).join("; ");
  } catch (error) {
    logger.error(error, `Cannot read ${file}, playing without signing in to YouTube`);
    return undefined;
  }
}

const YOUTUBE_LINK =
  /^(https?:\/\/)?(youtu\.be\/|((www|m|music|gaming)\.)?youtube\.com\/(embed|v|shorts|watch|playlist|live))/;

/** True for a link of YouTube, false for words to search. */
function isYoutubeLink(text: string) {
  return YOUTUBE_LINK.test(text.trim());
}

/**
 * The songs of YouTube, and the search of words.
 */
class YoutubeSource implements MusicSource {
  readonly name = "YouTube";

  handles(link: string) {
    return isYoutubeLink(link);
  }

  /**
   * Create the source stream for Player to run.
   * The audio in WebM with Opus is taken when the video has it, as Discord
   * plays it as it is: any other format needs FFmpeg to be converted.
   * @param url The url to create.
   * @param startSeconds Where to start, from the segment holding it. A video
   * that cannot start there fails on the stream, once it is read.
   * @returns The stream of the audio, and if it is WebM with Opus.
   */
  public async stream({ url }: AudioInfo, startSeconds?: number): Promise<Audio> {
    const yt = client();
    const info = await yt.getInfo(url);
    const opusOnly: FormatCriteria = {
      hasAudio: true,
      hasVideo: false,
      container: "webm",
      audioCodec: "opus",
    };
    const opus = info.formats.some(
      (format) =>
        format.hasAudio &&
        !format.hasVideo &&
        format.container === "webm" &&
        format.audioCodec?.startsWith("opus")
    );

    const stream = yt.download(info, {
      quality: Quality.HighestAudio,
      filter: opus ? opusOnly : { hasAudio: true, hasVideo: false },
      highWaterMark: 20 * 1024 * 1024,
      startTimeMs: startSeconds === undefined ? undefined : startSeconds * 1000,
    });
    return { stream, opus };
  }

  /**
   * The first playable video found for the words.
   * @throws When YouTube cannot be reached.
   */
  public async search(words: string): Promise<AudioInfo[]> {
    const found = await client().search(words, { limit: 5 });
    const song = found.find((video) => this.playable(video));
    return song ? [this.info(song)] : [];
  }

  /**
   * The video of the link, or the videos of its playlist.
   * @throws When YouTube cannot be reached or the video is not available.
   */
  public async find(link: string): Promise<AudioInfo[]> {
    const trimmed = link.trim();
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    const hasVideo =
      url.searchParams.has("v") || /youtu\.be|\/(embed|v|shorts|live)\//.test(url.href);

    if (url.searchParams.has("list")) {
      try {
        const playlist = await client().getPlaylist(url.href, {
          limit: PLAYLIST_LIMIT,
        });
        return playlist.videos
          .filter((video) => this.playable(video))
          .map((video) => this.info(video));
      } catch (error) {
        // A mix or a private list: play the video of the link, if any
        if (!hasVideo) throw error;
        logger.warn(
          `Cannot read the playlist of ${url.href}: ${(error as Error).message}`
        );
      }
    }

    const { videoDetails } = await client().getInfo(url.href);
    if (videoDetails.isLive) return [];
    return [
      {
        url: `https://youtu.be/${videoDetails.id}`,
        title: videoDetails.title,
        length: videoDetails.lengthSeconds,
      },
    ];
  }

  /** A live stream or a premiere not started has no end to play to. */
  private playable(video: VideoSummary) {
    return !video.isLive && !video.isUpcoming;
  }

  private info(video: VideoSummary): AudioInfo {
    return {
      url: `https://youtu.be/${video.id}`,
      title: video.title,
      length: video.lengthSeconds,
    };
  }
}

export { YoutubeSource, isYoutubeLink, readCookie };
