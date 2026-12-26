import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import type { SoundcloudTrack } from "soundcloud.ts";
import { SoundcloudClient, SoundcloudSource, warmUpSoundcloud } from "./SoundcloudSource";

const track = (title: string, more: Partial<SoundcloudTrack> = {}) =>
  ({
    title,
    permalink_url: `https://soundcloud.com/artist/${title}`,
    duration: 30_000,
    full_duration: 185_400,
    policy: "ALLOW",
    streamable: true,
    ...more,
  }) as SoundcloudTrack;

/** A FFmpeg that ends with the code, after printing its reason. */
const fakeFfmpeg = () => {
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    exitCode: null as number | null,
    killed: false,
    kill() {
      this.killed = true;
      return true;
    },
  });
  return child;
};

describe("SoundcloudSource", () => {
  let asked: string[];
  let spawned: string[][];
  let child: ReturnType<typeof fakeFfmpeg>;
  let streamLink: string | null;

  const soundcloud: SoundcloudClient = {
    tracks: { get: async (link) => (asked.push(`track ${link}`), track(String(link).split("/").pop()!)) },
    playlists: {
      get: async (link) => {
        asked.push(`set ${link}`);
        const tracks = [track("free"), track("preview", { policy: "SNIP" }), track("blocked", { policy: "BLOCK" })];
        return { tracks } as never;
      },
    },
    util: { streamLink: async () => streamLink as string },
  };
  const source = new SoundcloudSource(
    () => soundcloud,
    (args) => (spawned.push(args), child as unknown as ChildProcessWithoutNullStreams),
    async (link) => (asked.push(`follow ${link}`), "https://soundcloud.com/artist/shared?si=abc&utm_source=x")
  );

  beforeEach(() => {
    asked = [];
    spawned = [];
    child = fakeFfmpeg();
    streamLink = "https://cf-hls-media.sndcdn.com/playlist.m3u8";
  });

  it("knows the links of tracks and sets, from the phone and the app too", () => {
    for (const link of [
      "https://soundcloud.com/artist/song",
      "soundcloud.com/artist/sets/album",
      "https://m.soundcloud.com/artist/song",
      "https://on.soundcloud.com/AbC12",
    ]) {
      assert.equal(source.handles(link), true, link);
    }
    for (const link of ["https://soundcloud.com/artist", "https://youtu.be/x", "soundcloud song"]) {
      assert.equal(source.handles(link), false, link);
    }
  });

  it("finds a track with its whole length, from a link without what sharing adds", async () => {
    const songs = await source.find("https://m.soundcloud.com/artist/song?in=artist/sets/x&si=1");
    assert.deepEqual(asked, ["track https://soundcloud.com/artist/song"]);
    assert.deepEqual(songs, [{ url: "https://soundcloud.com/artist/song", title: "song", length: 185 }]);
  });

  it("gives the cover of a track in a size to show, or the picture of its artist", async () => {
    const { get } = soundcloud.tracks;
    const pictureOf = async (artwork_url: string | null, avatar_url: string) => {
      soundcloud.tracks.get = async () => track("song", { artwork_url, user: { avatar_url } } as never);
      return (await source.find("https://soundcloud.com/artist/song"))[0].picture;
    };
    try {
      const cover = "https://i1.sndcdn.com/artworks-large-1-large.png";
      const artist = "https://i1.sndcdn.com/avatars-2-large.jpg";
      assert.equal(await pictureOf(cover, artist), "https://i1.sndcdn.com/artworks-large-1-t300x300.png");
      assert.equal(await pictureOf(null, artist), "https://i1.sndcdn.com/avatars-2-t300x300.jpg");
      // The grey head of an artist without a picture says nothing
      assert.equal(await pictureOf(null, "https://a1.sndcdn.com/images/default_avatar_large.png"), undefined);
    } finally {
      soundcloud.tracks.get = get;
    }
  });

  it("follows a short link of the app to its track", async () => {
    await source.find("https://on.soundcloud.com/AbC12");
    assert.deepEqual(asked, ["follow https://on.soundcloud.com/AbC12", "track https://soundcloud.com/artist/shared"]);
  });

  it("keeps the tracks of a set that can be played", async () => {
    const songs = await source.find("https://soundcloud.com/artist/sets/album");
    assert.deepEqual(songs.map((song) => song.title), ["free"]);
  });

  it("says why a single track cannot be played", async () => {
    soundcloud.tracks.get = async () => track("preview", { policy: "SNIP" });
    await assert.rejects(source.find("https://soundcloud.com/artist/preview"), /preview is only for SoundCloud Go\+/);
    soundcloud.tracks.get = async () => track("blocked", { policy: "BLOCK" });
    await assert.rejects(source.find("https://soundcloud.com/artist/blocked"), /not available in this country/);
  });

  it("plays the stream through FFmpeg as Opus, from the second of a seek", async () => {
    const audio = await source.stream({ url: "https://soundcloud.com/artist/song", title: "song" }, 42);
    assert.equal(audio.opus, true);
    const args = spawned[0];
    // Seeking before -i gives no audio from the HLS of SoundCloud
    assert.deepEqual(args.slice(args.indexOf("-i"), args.indexOf("-i") + 4), ["-i", streamLink, "-ss", "42"]);
    assert.ok(args.includes("libopus"));

    const plain = await source.stream({ url: "https://soundcloud.com/artist/song", title: "song" });
    assert.ok(plain && !spawned[1].includes("-ss"));
  });

  it("stops FFmpeg when the song is no longer read, like a skip", async () => {
    const { stream } = await source.stream({ url: "https://soundcloud.com/artist/song", title: "song" });
    stream.destroy();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(child.killed, true);
  });

  it("fails the stream with the reason of FFmpeg", async () => {
    const { stream } = await source.stream({ url: "https://soundcloud.com/artist/song", title: "song" });
    const failed = new Promise<Error>((resolve) => stream.on("error", resolve));
    child.stderr.write("Server returned 403 Forbidden");
    child.emit("close", 1);
    assert.match((await failed).message, /FFmpeg stopped \(1\): Server returned 403 Forbidden/);
  });

  it("fails the stream when FFmpeg closed its output first, as it does", async () => {
    const { stream } = await source.stream({ url: "https://soundcloud.com/artist/song", title: "song" });
    const failed = new Promise<Error>((resolve, reject) => {
      stream.on("error", resolve);
      stream.on("end", () => reject(new Error("ended as if it was whole")));
    });
    stream.resume();
    child.stdout.end();
    await new Promise((resolve) => setTimeout(resolve, 10));
    child.emit("close", 1);
    assert.match((await failed).message, /FFmpeg stopped \(1\)/);
  });

  it("ends the stream with FFmpeg", async () => {
    const { stream } = await source.stream({ url: "https://soundcloud.com/artist/song", title: "song" });
    const ended = new Promise((resolve) => stream.on("end", resolve));
    const read: Buffer[] = [];
    stream.on("data", (chunk) => read.push(chunk));
    child.stdout.end("audio");
    await new Promise((resolve) => setTimeout(resolve, 10));
    child.exitCode = 0;
    child.emit("close", 0);
    await ended;
    assert.equal(Buffer.concat(read).toString(), "audio");
    assert.equal(child.killed, false);
  });

  it("refuses a track without any stream", async () => {
    streamLink = null;
    await assert.rejects(source.stream({ url: "https://soundcloud.com/artist/song", title: "song" }), /no stream/);
    assert.deepEqual(spawned, []);
  });
});

describe("warmUpSoundcloud", () => {
  it("finds the client id once, before the first song", async () => {
    let asked = 0;
    const errors: unknown[] = [];
    await warmUpSoundcloud(async () => (asked++, "id"), { error: (error) => errors.push(error) });
    assert.equal(asked, 1);
    assert.deepEqual(errors, []);
  });

  it("logs that SoundCloud cannot be reached, without failing the start of the bot", async () => {
    const errors: [unknown, string | undefined][] = [];
    const down = async () => {
      throw new Error("fetch failed");
    };
    await warmUpSoundcloud(down, { error: (error, context) => errors.push([error, context]) });
    assert.equal(errors.length, 1);
    assert.match(String(errors[0][0]), /fetch failed/);
    assert.match(errors[0][1] ?? "", /first song/);
  });
});
