import assert from "node:assert/strict";
import { AudioPlayer, AudioPlayerStatus } from "@discordjs/voice";
import { Readable } from "node:stream";
import { Updater } from "../Updater";
import { Player } from "./Player";

/** The start of a WebM file with an Opus track, and a part of it with one packet. */
const HEADER = Buffer.concat([
  Buffer.from("1a45dfa380" + "1853806780" + "1654ae6b80" + "ae80" + "d78101" + "838102" + "63a293", "hex"),
  Buffer.from("OpusHead"),
  Buffer.from("01020000" + "80bb0000" + "000000", "hex"),
]);
const AUDIO = Buffer.from("1f43b67580" + "a387" + "81000080" + "fcfffe", "hex");

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe("Player seek", () => {
  const realPlay = AudioPlayer.prototype.play;
  let player: Player;
  let sent: unknown[];
  let played: number;
  let sources: { url: string; start?: number; stream: Readable }[];

  beforeEach(() => {
    played = 0;
    sent = [];
    sources = [];
    // Plays for real without a voice connection, except reading the audio
    AudioPlayer.prototype.play = function (this: AudioPlayer) {
      played++;
      const resource = { playbackDuration: 0, readable: true, silencePaddingFrames: 5, silenceRemaining: -1, playStream: new Readable({ read() {} }) };
      (this as any).state = { status: AudioPlayerStatus.Playing, resource, onStreamError() {} };
    };
    player = new Player();
    player.updater = { send: async (message: unknown) => sent.push(message) } as unknown as Updater;
    (player as any).playing = { url: "https://youtu.be/a", title: "A", length: "300" };
    (player as any).library = {
      stream: async ({ url }: { url: string }, start?: number) => {
        const stream = new Readable({ read() {} });
        sources.push({ url, start, stream });
        return { stream, opus: true };
      },
    };
  });
  afterEach(() => {
    player.stop();
    AudioPlayer.prototype.play = realPlay;
  });

  it("seeks from the asked time without announcing the song again", async () => {
    const seeking = player.seek(90);
    await tick();
    assert.equal(played, 0, "the old audio plays until the new one is read");
    sources[0].stream.push(HEADER);
    await tick();
    assert.equal(played, 0, "the header is not audio yet");
    sources[0].stream.push(AUDIO);
    await seeking;

    assert.equal(sources[0].url, "https://youtu.be/a");
    assert.equal(sources[0].start, 90);
    assert.equal(played, 1);
    assert.equal(player.position, 90);
    assert.deepEqual(sent, []);
  });

  it("keeps the song when the new audio is empty", async () => {
    const seeking = player.seek(90);
    await tick();
    sources[0].stream.push(HEADER);
    sources[0].stream.push(null);
    await assert.rejects(seeking);
    assert.equal(played, 0);
    assert.equal(player.current?.title, "A");
  });

  it("refuses a time past the end", async () => {
    (player as any).playing.length = "61";
    await assert.rejects(player.seek(61), /1:01/);
    assert.equal(sources.length, 0);
  });

  it("refuses to seek without a song, or while it loads", async () => {
    player.play();
    await assert.rejects(player.seek(5), /still loading/);
    player.stop();
    await assert.rejects(player.seek(5), /no song playing/);
  });

  it("keeps the song when the audio cannot be read", async () => {
    const seeking = player.seek(90);
    await tick();
    sources[0].stream.destroy(new Error("no seek index"));
    await assert.rejects(seeking, /no seek index/);
    assert.equal(played, 0);
    assert.equal(player.current?.title, "A");
  });

  it("keeps the song when the audio fails after its header", async () => {
    const seeking = player.seek(90);
    await tick();
    sources[0].stream.push(HEADER);
    await tick();
    sources[0].stream.destroy(new Error("HTTP 500"));
    await assert.rejects(seeking, /HTTP 500/);
    assert.equal(played, 0);
    assert.equal(player.current?.title, "A");
  });

  const changes: [string, () => void][] = [
    ["skipped", () => player.skip(null)],
    ["stopped", () => player.stop()],
    ["started again", () => player.play()],
  ];
  for (const [name, change] of changes) {
    it(`drops the late audio of a seek when the song was ${name}`, async () => {
      const seeking = player.seek(90);
      await tick();
      change();
      sources[0].stream.push(Buffer.concat([HEADER, AUDIO]));
      await assert.rejects(seeking, /changed/);
      assert.equal(sources[0].stream.destroyed, true);
      assert.notEqual(player.position, 90);
    });
  }

  it("drops the late audio of a seek when the song ended", async () => {
    player.list.push({ id: 1, url: "https://youtu.be/b", title: "B" });
    const seeking = player.seek(90);
    await tick();
    (player as any).onIdle();
    sources[0].stream.push(Buffer.concat([HEADER, AUDIO]));
    await assert.rejects(seeking, /changed/);
    assert.equal(player.current?.title, "B");
    assert.notEqual(player.position, 90);
  });

  it("stays paused when paused while a seek loads", async () => {
    const seeking = player.seek(90);
    await tick();
    AudioPlayer.prototype.play.call(player, {} as never);
    assert.equal(player.pause(), true);
    sources[0].stream.push(Buffer.concat([HEADER, AUDIO]));
    await assert.rejects(seeking, /paused/);
    assert.equal(player.isPaused, true);
  });

  it("skips a paused song", async () => {
    player.list.push({ id: 1, url: "https://youtu.be/b", title: "B" });
    AudioPlayer.prototype.play.call(player, {} as never);
    player.pause();
    assert.deepEqual(player.skip(null).map(({ title }) => title), ["A"]);
    await tick();
    assert.equal(player.current?.title, "B");
    assert.deepEqual(sources.map(({ url }) => url), ["https://youtu.be/b"]);
    assert.equal(played, 2, "A, then B");
  });

  it("only takes the last of two seeks", async () => {
    const first = player.seek(90);
    const second = player.seek(120);
    await tick();
    sources.forEach(({ stream }) => stream.push(Buffer.concat([HEADER, AUDIO])));
    await assert.rejects(first, /changed/);
    await second;
    assert.equal(player.position, 120);
    assert.equal(played, 1);
  });

  it("counts from 0 for a song started after a seek, and announces it", async () => {
    (player as any).offset = 90;
    player.play();
    await tick();
    assert.equal(player.position, 0);
    assert.equal(sent.length, 1);
  });
});
