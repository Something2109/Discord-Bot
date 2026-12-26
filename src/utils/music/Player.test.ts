import assert from "node:assert/strict";
import { AudioPlayerStatus } from "@discordjs/voice";
import { Readable } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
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

  describe("audio that fails once it is there, like a refused download", () => {
    let loads: number;
    const refused = () => {
      loads = 0;
      return new Player({
        find: async () => [],
        stream: async () => {
          loads++;
          const stream = new Readable({ read() {} });
          setImmediate(() => stream.destroy(new Error("Status code: 403")));
          return { stream, opus: true };
        },
      });
    };
    /** Until it gives up, then long enough to see that it tries no more. */
    const stopped = async (player: Player) => {
      for (let i = 0; i < 100 && player.current; i++) await sleep(20);
      await sleep(50);
    };
    const songs = Array.from({ length: 10 }, (_, i) => ({ url: `https://youtu.be/${i}`, title: `Song ${i}` }));

    it("stops looping it after 3 failures in a row", async () => {
      const player = refused();
      player.loop();
      player.enqueue(songs.slice(0, 1));
      await stopped(player);
      assert.equal(loads, 3);
      assert.equal(player.current, undefined);
    });

    it("keeps the rest of the queue after 3 failures in a row", async () => {
      const player = refused();
      player.enqueue(songs);
      await stopped(player);
      assert.equal(loads, 3);
      assert.equal(player.list.length, 7);
    });
  });

  it("skips the asked number of songs, and removes only from positions of the queue", () => {
    const player = new Player({ find: async () => [], stream: () => new Promise(() => {}) });
    player.enqueue(["A", "B", "C", "D"].map((title) => ({ url: title, title })));

    assert.deepEqual(player.skip(1).map((song) => song.title), ["A"]);
    assert.equal(player.current?.title, "B");
    assert.deepEqual(player.remove(0, null), []);
    assert.deepEqual(player.remove(-1, 1), []);
    assert.equal(player.list.length, 2);
    assert.deepEqual(player.skip(2).map((song) => song.title), ["B", "C"]);
  });

  it("removes the chosen song after the queue moved or was shuffled, and only once", () => {
    const player = new Player({ find: async () => [], stream: () => new Promise(() => {}) });
    const same = { url: "same", title: "Same" };
    player.enqueue([same, { url: "b", title: "B" }, same, { url: "c", title: "C" }, same]);
    const { id } = player.list.find((song) => song.title === "C")!;

    player.skip(null);
    player.shuffle();
    assert.equal(player.list[player.positionOf(id)! - 1].title, "C");
    assert.deepEqual(player.remove(player.positionOf(id)!, null).map((song) => song.title), ["C"]);
    assert.equal(player.positionOf(id), undefined);
    // The same link more than once is still more than one song
    assert.equal(new Set(player.list.map((song) => song.id)).size, player.list.length);
  });

  it("turns the loop off when stopped", () => {
    const player = new Player();
    player.loop();
    player.stop();
    assert.equal(player.isLooping, false);
  });

  it("skips a song whose audio is still buffering", () => {
    const player = new Player({ find: async () => [], stream: () => new Promise(() => {}) });
    player.enqueue(["A", "B"].map((title) => ({ url: title, title })));
    (player as any).starting = undefined;
    const resource = { silencePaddingFrames: 5, silenceRemaining: -1, playStream: new Readable({ read() {} }) };
    (player as any).state = {
      status: AudioPlayerStatus.Buffering,
      resource,
      onReadableCallback() {},
      onFailureCallback() {},
      onStreamError() {},
    };
    player.skip(null);
    assert.equal(player.current?.title, "B");
  });

  describe("skipping while looping", () => {
    const songs = ["A", "B", "C"].map((title) => ({ url: `https://youtu.be/${title}`, title }));
    let player: Player;

    beforeEach(() => {
      player = new Player({ find: async () => [], stream: () => new Promise(() => {}) });
      player.enqueue(songs);
      player.loop();
    });

    /** Fake the audio of the current song, as if it had loaded. */
    const playing = () => {
      (player as any).starting = undefined;
      const resource = { silencePaddingFrames: 5, silenceRemaining: -1, playStream: new Readable({ read() {} }) };
      (player as any).state = { status: AudioPlayerStatus.Playing, resource, onStreamError() {} };
    };
    const end = () => ((player as any).state = { status: AudioPlayerStatus.Idle });

    it("moves to the next song and loops that one", () => {
      playing();
      player.skip(null);
      end();
      assert.equal(player.current?.title, "B");
      assert.equal(player.isLooping, true);

      playing();
      end();
      assert.equal(player.current?.title, "B", "a song that ends by itself is looped");
    });

    it("moves on from a song that loads or is paused", () => {
      player.skip(null);
      assert.equal(player.current?.title, "B");

      playing();
      player.pause();
      player.skip(null);
      assert.equal(player.current?.title, "C");
    });

    it("plays nothing after the last song, and loops the next one added", () => {
      player.skip(3);
      assert.equal(player.current?.title, undefined);
      player.skip(null);

      player.enqueue([songs[0]]);
      playing();
      end();
      assert.equal(player.current?.title, "A");
    });
  });

  it("shuffles the queue once, keeping the song playing and every song", () => {
    const player = new Player();
    const queue = Array.from({ length: 50 }, (_, i) => ({ url: `https://youtu.be/${i}`, title: `Song ${i}` }));
    (player as any).playing = { url: "https://youtu.be/a", title: "A" };
    player.list.push(...queue.map((song, id) => ({ ...song, id })));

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
