import type { ChildProcessWithoutNullStreams } from "node:child_process";
import path from "node:path";
import { PassThrough, pipeline, Readable } from "node:stream";
import { piped, spawnFfmpeg, toOpus } from "./ffmpeg";
import { Audio, AudioInfo, MusicSource } from "./MusicSource";
import { openFile } from "./publicFile";

const FILE = /\.(mp3|ogg|oga|opus|m4a|aac|flac|wav|weba|webm)$/i;

/** How long a file is read to know its length, in milliseconds: a radio never ends. */
const READ_TIME = 10_000;

/** Read ahead of the song, in bytes, as a server closes a connection left waiting, like during a pause. */
const READ_AHEAD = 32 * 1024 * 1024;

const MAX_TITLE = 200;

/** FFmpeg may only read what it is given: a playlist sent as a song could name an address of the network. */
const INPUT = ["-protocol_whitelist", "pipe", "-i", "pipe:0"];

/**
 * The audio files at a web address, like an .mp3, or a file sent on Discord.
 */
class FileSource implements MusicSource {
  readonly name = "Audio file";

  /** @param readTime How long a file is read to know its length, shorter in the tests. */
  constructor(
    private readonly open: (link: string) => Promise<Readable> = openFile,
    private readonly readTime = READ_TIME
  ) {}

  handles(link: string) {
    const url = parse(link);
    return !!url && /^https?:$/.test(url.protocol) && FILE.test(url.pathname);
  }

  /** @throws When the file cannot be read, or is not audio. */
  async find(link: string): Promise<AudioInfo[]> {
    const url = new URL(link.trim());
    const { title, artist, length } = await this.inspect(url.href);
    const name = title ? [artist, title].filter(Boolean).join(" - ") : fileName(url);
    return [{ url: url.href, title: name.slice(0, MAX_TITLE), ...(length && { length }) }];
  }

  /** @throws When the file cannot be read any more. */
  async stream({ url }: AudioInfo, startSeconds?: number): Promise<Audio> {
    const file = await this.open(url);
    const child = spawnFfmpeg(toOpus(INPUT, startSeconds));
    const stream = piped(child);
    feed(file, child, (error) => stream.destroy(error));
    return { stream, opus: true };
  }

  /** Read the whole file without decoding it, as the start of most does not tell their length. */
  private async inspect(link: string) {
    const file = await this.open(link);
    const child = spawnFfmpeg([
      "-hide_banner", "-nostats", ...INPUT, "-map", "0:a:0", "-c", "copy", "-progress", "pipe:1", "-f", "null", "-",
    ]);
    let cut: Error | undefined;
    feed(file, child, (error) => (cut = error));

    let told = "";
    let progress = "";
    child.stderr.on("data", (chunk: Buffer) => (told = `${told}${chunk}`.slice(0, 20_000)));
    child.stdout.on("data", (chunk: Buffer) => (progress = `${progress}${chunk}`.slice(-2000)));
    const timer = setTimeout(() => child.kill(), this.readTime);
    await new Promise<void>((resolve, reject) => child.on("close", () => resolve()).on("error", reject)).finally(() =>
      clearTimeout(timer)
    );

    if (cut) throw cut;
    if (!/Stream #0:\d.*: Audio:/.test(told)) throw new Error("this is not an audio file");
    const ended = progress.includes("progress=end");
    const read = Number(progress.match(/.*out_time_us=(\d+)/s)?.[1]);
    // An .m4a with its index at the end can only be read whole
    if (ended && !read) throw new Error("this file has no audio, or cannot be played while it loads");

    // The tags after the picture are its own
    const tags = told.split(/Stream #0:\d.*: Video:/)[0];
    const tag = (name: string) => tags.match(new RegExp(`^\\s+${name}\\s*: (.+)$`, "im"))?.[1].trim();
    return { title: tag("title"), artist: tag("artist"), length: ended ? Math.round(read / 1e6) : undefined };
  }
}

function parse(link: string): URL | undefined {
  try {
    return new URL(link.trim());
  } catch {
    // Not a link, like words to search
    return undefined;
  }
}

/** The name of the file without its extension. */
function fileName(url: URL): string {
  const name = path.posix.basename(url.pathname).replace(FILE, "");
  try {
    return decodeURIComponent(name);
  } catch {
    // A % that encodes nothing
    return name;
  }
}

/** Give the file to FFmpeg, closing it once FFmpeg stops, and telling when its connection is cut. */
function feed(file: Readable, child: ChildProcessWithoutNullStreams, onCut: (error: Error) => void) {
  file.on("error", (error: NodeJS.ErrnoException) => {
    // The others come from FFmpeg closing its input, which tells its own reason
    if (error.code === "ECONNRESET") onCut(new Error("the connection to the file was cut"));
  });
  pipeline(file, new PassThrough({ highWaterMark: READ_AHEAD }), child.stdin, () => {});
  child.on("close", () => file.destroy());
}

export { FileSource };
