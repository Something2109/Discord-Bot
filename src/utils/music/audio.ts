import { AudioResource, createAudioResource, StreamType } from "@discordjs/voice";
import { once } from "node:events";
import { Readable } from "node:stream";

/** @throws When the audio needs FFmpeg and there is none. */
function resourceOf(stream: Readable, opus: boolean): AudioResource {
  return createAudioResource(stream, {
    inputType: opus ? StreamType.WebmOpus : StreamType.Arbitrary,
  });
}

/**
 * Wait until there is audio to play. The header of the file comes before the audio
 * is asked for, so only the first packet tells that starting from a time worked.
 * @throws When there is none, or why it cannot be read.
 */
async function firstPacket({ playStream }: AudioResource): Promise<void> {
  await once(playStream, "readable");
  // Also told at the end of an audio without any
  if (playStream.readableLength === 0) throw new Error("there is no audio from there");
}

/** Close audio that will not play. */
function drop(...streams: (Readable | undefined)[]) {
  for (const stream of streams) {
    stream?.on("error", () => {});
    stream?.destroy();
  }
}

export { drop, firstPacket, resourceOf };
