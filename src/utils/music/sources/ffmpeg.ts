import { ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { PassThrough } from "node:stream";
import ffmpegPath from "ffmpeg-static";

/** Starts FFmpeg with the arguments. */
type Spawner = (args: string[]) => ChildProcessWithoutNullStreams;

/** The bitrate of the Opus sent to Discord, which takes at most 128 kb/s from a server without boost. */
const BITRATE = "128k";

const spawnFfmpeg: Spawner = (args) => {
  if (!ffmpegPath) throw new Error("FFmpeg is missing, reinstall the packages of the bot");
  return spawn(ffmpegPath, args, { windowsHide: true });
};

/**
 * The arguments turning an input into Opus, from a second of it.
 * It reads up to the second, as seeking before -i gives no audio from the HLS of SoundCloud nor from a pipe.
 */
const toOpus = (input: string[], startSeconds?: number) => [
  "-hide_banner", "-loglevel", "error", ...input, ...(startSeconds ? ["-ss", String(startSeconds)] : []),
  "-vn", "-c:a", "libopus", "-b:a", BITRATE, "-f", "webm", "pipe:1",
];

/** The output of FFmpeg, stopping FFmpeg when it is no longer read, like a skipped song. */
function piped(child: ChildProcessWithoutNullStreams) {
  // The output of FFmpeg ends before its code is known, so its end alone does not end the audio
  const audio = new PassThrough();
  child.stdout.pipe(audio, { end: false });
  let told = "";
  child.stderr.on("data", (chunk: Buffer) => (told = `${told}${chunk}`.slice(-500)));
  child.on("error", (error) => audio.destroy(error));
  child.on("close", (code) => {
    if (code === 0) audio.end();
    else audio.destroy(new Error(`FFmpeg stopped (${code}): ${told.trim() || "no reason given"}`));
  });
  audio.on("close", () => {
    if (child.exitCode === null) child.kill();
  });
  return audio;
}

export { piped, Spawner, spawnFfmpeg, toOpus };
