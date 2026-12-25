import assert from "node:assert/strict";
import { AudioPlayerStatus } from "@discordjs/voice";
import { Readable } from "node:stream";
import { Updater } from "../Updater";
import { Player } from "./Player";

describe("Player", () => {
  it("moves on when the song is skipped while its audio loads, without playing it", async () => {
    const player = new Player();
    const loads: { url: string; finish: (stream: Readable) => void }[] = [];
    (player as any).library = {
      find: async () => [
        { url: "https://youtu.be/a", title: "A" },
        { url: "https://youtu.be/b", title: "B" },
      ],
      stream: ({ url }: { url: string }) =>
        new Promise((resolve) => loads.push({ url, finish: (stream) => resolve({ stream, opus: true }) })),
    };

    await player.add("anything");
    assert.equal(player.current?.title, "A");
    player.skip(null);
    assert.equal(player.current?.title, "B");

    // The late audio of A is dropped, B is the one loading
    const late = new Readable({ read() {} });
    loads[0].finish(late);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(late.destroyed, true);
    assert.equal(loads.length, 2);
    assert.equal(loads[1].url, "https://youtu.be/b");
    assert.equal(player.state.status, AudioPlayerStatus.Idle);
  });

  /** A player whose songs cannot be loaded, except the ones named here. */
  const failing = (count: number, ...good: string[]) => {
    const player = new Player();
    const sent: any[] = [];
    player.updater = { send: async (message: any) => sent.push(message) } as unknown as Updater;
    (player as any).library = {
      stream: async ({ url }: { url: string }) => {
        if (good.includes(url)) return new Promise(() => {});
        throw new Error("Video unavailable");
      },
    };
    player.enqueue(Array.from({ length: count }, (_, i) => ({ url: `${i}`, title: `Song ${i}` })));
    return { player, sent };
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  it("goes on with the next song when a video is unavailable", async () => {
    const { player, sent } = failing(4, "2");
    await settle();
    assert.equal(player.current?.title, "Song 2");
    assert.deepEqual(player.list.map((song) => song.title), ["Song 3"]);
    assert.equal(sent.length, 2);
  });

  it("stops after 3 failures in a row, keeping the rest of the queue", async () => {
    const { player, sent } = failing(10);
    await settle();
    assert.equal(sent.length, 3);
    assert.equal(player.current, undefined);
    assert.equal(player.list.length, 7);

    player.enqueue([{ url: "new", title: "New" }]);
    await settle();
    assert.equal(sent.length, 6, "a new song gives it 3 more tries");
  });

  it("reports a song that cannot be converted instead of throwing, and keeps the queue", async () => {
    const player = new Player();
    const sent: any[] = [];
    player.updater = { send: async (message: any) => sent.push(message) } as unknown as Updater;
    (player as any).library = {
      find: async () => [
        { url: "https://youtu.be/a", title: "A" },
        { url: "https://youtu.be/b", title: "B" },
      ],
      stream: async () => ({ stream: new Readable({ read() {} }), opus: false }),
    };
    (player as any).resource = () => {
      throw new Error("FFmpeg/avconv not found!");
    };

    const added = await player.add("anything");
    await settle();
    assert.equal(added.length, 2);
    assert.equal(player.current, undefined);
    assert.deepEqual(player.list.map((song) => song.title), ["B"]);
    assert.equal(sent[0].description, "Error when playing A: FFmpeg/avconv not found!");
  });

  it("announces a new song with buttons, but not a song resumed after a pause", () => {
    const player = new Player();
    const sent: any[] = [];
    player.updater = { send: async (message: any) => sent.push(message) } as unknown as Updater;
    (player as any).playing = { title: "Song 1", url: "https://youtu.be/1" };

    const onPlaying = (from: AudioPlayerStatus) =>
      (player as any).onPlaying({ status: from });

    onPlaying(AudioPlayerStatus.Buffering);
    onPlaying(AudioPlayerStatus.Paused);
    onPlaying(AudioPlayerStatus.AutoPaused);

    assert.equal(sent.length, 1);
    assert.equal(sent[0].description, "Playing Song 1");
    assert.deepEqual(
      sent[0].buttons.map((button: any) => button.command),
      ["music pause", "music skip", "music stop", "music panel"]
    );
  });

  it("shuffles the queue once, keeping the song playing and every song", () => {
    const player = new Player();
    const queue = Array.from({ length: 50 }, (_, i) => ({ url: `https://youtu.be/${i}`, title: `Song ${i}` }));
    (player as any).playing = { url: "https://youtu.be/a", title: "A" };
    player.list.push(...queue);

    assert.equal(player.shuffle(), 50);
    assert.equal(player.current?.title, "A");
    const titles = player.list.map((song) => song.title);
    const before = queue.map((song) => song.title);
    assert.notDeepEqual(titles, before);
    assert.deepEqual([...titles].sort(), [...before].sort());
  });

  it("tells the song playing, the loop and the pause", () => {
    const player = new Player();
    assert.equal(player.current, undefined);
    assert.equal(player.isPaused, false);
    player.loop();
    assert.equal(player.isLooping, true);
  });
});
