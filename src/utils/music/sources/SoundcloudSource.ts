import Soundcloud, { SoundcloudTrack } from "soundcloud.ts";
import { Logger } from "../../Logger";
import { piped, Spawner, spawnFfmpeg, toOpus } from "./ffmpeg";
import { Audio, AudioInfo, MusicSource } from "./MusicSource";

/** What the source uses of the library, faked in the tests. */
type SoundcloudClient = {
  tracks: Pick<Soundcloud["tracks"], "get">;
  playlists: Pick<Soundcloud["playlists"], "get">;
  util: Pick<Soundcloud["util"], "streamLink">;
};

/** Follows a short link to the page it opens. */
type Resolver = (link: string) => Promise<string>;

const LINK = /^(https?:\/\/)?(((www|m)\.)?soundcloud\.com\/[^/?#\s]+\/[^?#\s]+|on\.soundcloud\.com\/\w+)/;

let shared: Soundcloud | undefined;

/** One client for every player: it finds the client id of SoundCloud once. */
function client(): Soundcloud {
  shared ??= new Soundcloud();
  return shared;
}

/**
 * Find the client id of SoundCloud while the bot starts: it reads the scripts of the site one by one,
 * which takes seconds the first song would otherwise wait.
 * A failure is only logged, as the first song asks for the id again.
 */
async function warmUpSoundcloud(
  find: () => Promise<string> = () => client().api.getClientId(),
  log: Pick<Logger, "error"> = new Logger("SCD")
): Promise<void> {
  try {
    await find();
  } catch (error) {
    log.error(error, "Cannot reach SoundCloud yet, the first song tries again");
  }
}

/** The app shares links of on.soundcloud.com, opening the page of the track. */
const followLink: Resolver = async (link) => (await fetch(link, { method: "HEAD", redirect: "follow" })).url;

/**
 * The tracks and sets of SoundCloud, played through FFmpeg so they can start at any second.
 */
class SoundcloudSource implements MusicSource {
  readonly name = "SoundCloud";

  constructor(
    private readonly soundcloud: () => SoundcloudClient = client,
    private readonly ffmpeg: Spawner = spawnFfmpeg,
    private readonly follow: Resolver = followLink
  ) {}

  handles(link: string) {
    return LINK.test(link.trim());
  }

  /**
   * The track of the link, or the tracks of its set that can be played.
   * @throws Why a track cannot be played, or when SoundCloud cannot be reached.
   */
  async find(link: string): Promise<AudioInfo[]> {
    const page = await this.page(link);
    if (/^\/[^/]+\/sets\//.test(new URL(page).pathname)) {
      const set = await this.soundcloud().playlists.get(page);
      return set.tracks.filter((track) => !unplayable(track)).map(info);
    }

    const track = await this.soundcloud().tracks.get(page);
    const reason = unplayable(track);
    if (reason) throw new Error(`${track.title} ${reason}`);
    return [info(track)];
  }

  /**
   * The audio of the track, turned into Opus by FFmpeg.
   * @throws When SoundCloud gives no stream for the track.
   */
  async stream({ url }: AudioInfo, startSeconds?: number): Promise<Audio> {
    // The library says a string, but gives null for a track without any stream
    const link: string | null = await this.soundcloud().util.streamLink(url);
    if (!link) throw new Error("SoundCloud gives no stream for this track");

    const child = this.ffmpeg(toOpus(["-i", link], startSeconds));
    return { stream: piped(child), opus: true };
  }

  /** The page of the link on soundcloud.com, without what the share buttons add. */
  private async page(link: string) {
    let url = new URL(/^https?:\/\//.test(link.trim()) ? link.trim() : `https://${link.trim()}`);
    if (url.hostname === "on.soundcloud.com") url = new URL(await this.follow(url.href));
    if (!/^((www|m)\.)?soundcloud\.com$/.test(url.hostname)) throw new Error(`${link} is not a page of SoundCloud`);
    return `https://soundcloud.com${url.pathname.replace(/\/$/, "")}`;
  }
}

/** Why the track cannot be played, if it cannot. */
function unplayable(track: SoundcloudTrack): string | undefined {
  if (track.policy === "BLOCK") return "is not available in this country";
  // A preview of 30 seconds of a SoundCloud Go+ track
  if (track.policy === "SNIP") return "is only for SoundCloud Go+";
  if (track.streamable === false) return "cannot be played outside SoundCloud";
}

/** The cover of the track, else the picture of its artist like on SoundCloud, large enough for the panel. */
function pictureOf({ artwork_url, user }: SoundcloudTrack): string | undefined {
  const picture = artwork_url || user?.avatar_url;
  // Only the host of uploaded pictures: the one of an artist without any is on another
  if (!picture?.startsWith("https://i1.sndcdn.com/")) return undefined;
  return picture.replace(/-large(\.\w+)$/, "-t300x300$1");
}

function info(track: SoundcloudTrack): AudioInfo {
  const picture = pictureOf(track);
  return {
    url: track.permalink_url,
    title: track.title,
    length: Math.round((track.full_duration || track.duration) / 1000),
    ...(picture && { picture }),
  };
}

export { SoundcloudSource, SoundcloudClient, warmUpSoundcloud };
