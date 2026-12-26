import assert from "node:assert/strict";
import { AudioPlayerStatus } from "@discordjs/voice";
import { MusicManager, QueueStore, SavedQueue } from "./MusicManager";
import type { AudioInfo } from "./sources/MusicSource";

describe("MusicManager state", () => {
  afterEach(() => MusicManager.destroy("g-state"));

  it("gives every song of the queue with its link and length", () => {
    const { player } = MusicManager.get("g-state");
    (player as any).queue = Array.from({ length: 25 }, (_, i) => ({
      url: `https://youtu.be/${i}`,
      title: `Song ${i}`,
      length: "61",
      picture: `https://i1.sndcdn.com/${i}.jpg`,
      id: 100 + i,
    }));

    const state = MusicManager.state("g-state")!;
    assert.equal(state.queue.length, 25);
    assert.deepEqual(state.queue[24], {
      url: "https://youtu.be/24",
      title: "Song 24",
      length: 61,
      picture: "https://i1.sndcdn.com/24.jpg",
      id: 124,
    });
    assert.equal(state.playing, undefined);
    assert.equal(state.position, undefined);
    assert.equal(state.voiceChannelId, undefined);
  });

  it("plays nothing found once the bot left", async () => {
    const { player } = MusicManager.get("g-state");
    let loads = 0;
    let found = (_songs: { url: string; title: string }[]) => {};
    (player as any).library = {
      find: () => new Promise((resolve) => (found = resolve)),
      stream: () => (loads++, new Promise(() => {})),
    };
    const adding = player.add("words");
    MusicManager.destroy("g-state");
    found([{ url: "https://youtu.be/a", title: "A" }]);

    await assert.rejects(adding, /left the voice channel/);
    assert.equal(loads, 0);
    assert.equal(player.current, undefined);
  });

  it("gives how far the song is, in whole seconds", () => {
    const { player } = MusicManager.get("g-state");
    Object.defineProperty(player, "position", { value: 90.7 });
    assert.equal(MusicManager.state("g-state")!.position, 90);
  });
});

describe("MusicManager history", () => {
  const guildId = "g-history";
  let played: [string, string, string | undefined][];

  beforeEach(() => {
    played = [];
    MusicManager.history = { add: (guild, { title, by }) => void played.push([guild, title, by]) };
  });
  afterEach(() => {
    MusicManager.destroy(guildId);
    MusicManager.history = undefined;
  });

  /** Tell the audio of the current song started, like after it loaded, a pause, a loop or a seek. */
  const starts = () => {
    const { player } = MusicManager.get(guildId);
    const { Idle, Playing } = AudioPlayerStatus;
    player.emit(Playing, { status: Idle } as never, { status: Playing } as never);
  };
  const loading = () => {
    const { player } = MusicManager.get(guildId);
    (player as any).library = { stream: () => new Promise(() => {}) };
    return player;
  };
  const song = (title: string): AudioInfo => ({ url: `https://youtu.be/${title}`, title });

  it("counts each song once it plays, with who asked, not again for a loop, a pause or a seek", () => {
    const player = loading();
    player.enqueue([song("A"), song("A")], "42");
    assert.deepEqual(played, [], "still loading");
    starts();
    starts();
    assert.deepEqual(played, [[guildId, "A", "42"]]);
    // The same link twice in the queue is two plays
    player.skip(null);
    starts();
    assert.equal(played.length, 2);
  });

  it("does not count again the song going on after a restart, but the next one", () => {
    loading();
    MusicManager.get(guildId).hold({ playing: song("A"), position: 5, looping: false, songs: [song("B")] });
    starts();
    assert.deepEqual(played, []);
    MusicManager.get(guildId).player.skip(null);
    starts();
    assert.deepEqual(played, [[guildId, "B", undefined]]);
  });

  it("keeps the music when the song cannot be saved", () => {
    MusicManager.history = { add: () => assert.fail("disk is full") };
    loading().enqueue([song("A")]);
    assert.doesNotThrow(starts);
  });
});

describe("MusicManager autoplay", () => {
  const guildId = "g-autoplay";
  const song = (title: string): AudioInfo => ({ url: `https://youtu.be/${title}`, title });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  let picks: number;

  beforeEach(() => {
    picks = 0;
    MusicManager.autoplay = { pick: () => song(`Auto ${++picks}`) };
  });
  afterEach(() => {
    MusicManager.destroy(guildId);
    MusicManager.autoplay = undefined;
  });

  const playerWith = (stream: () => Promise<unknown>) => {
    const { player } = MusicManager.get(guildId);
    (player as any).library = { stream };
    return player;
  };
  const loading = () => playerWith(() => new Promise(() => {}));

  it("goes on once the queue ends, the songs of the queue first", () => {
    const player = loading();
    player.enqueue([song("A"), song("B")]);
    player.skip(null);
    assert.equal(player.current?.title, "B");
    assert.equal(picks, 0);
    player.skip(null);
    assert.equal(player.current?.title, "Auto 1");
  });

  it("stays stopped when stopped, also while a song plays", () => {
    const player = loading();
    player.enqueue([song("A")]);
    player.stop();
    player.emit(AudioPlayerStatus.Idle, {} as never, {} as never);
    assert.equal(player.current, undefined);
    assert.equal(picks, 0);
  });

  it("gives up after 3 failures in a row", async () => {
    const player = playerWith(async () => {
      throw new Error("Video unavailable");
    });
    player.enqueue([song("A")]);
    await settle();
    await settle();
    assert.equal(picks, 2);
    assert.equal(player.current, undefined);
  });

  it("ends the music when no song can be chosen", () => {
    MusicManager.autoplay = { pick: () => assert.fail("disk is full") };
    const player = loading();
    player.enqueue([song("A")]);
    assert.doesNotThrow(() => player.skip(null));
    assert.equal(player.current, undefined);
  });
});

describe("MusicManager keep", () => {
  const queue = (): SavedQueue => ({
    playing: { url: "https://youtu.be/a", title: "A", length: 300 },
    position: 90,
    looping: true,
    songs: [{ url: "https://youtu.be/b", title: "B" }],
  });
  let rows: Map<string, SavedQueue>;
  let writes: string[];
  let store: QueueStore;

  beforeEach(() => {
    rows = new Map();
    writes = [];
    store = {
      all: () => rows,
      save: (id, saved) => (writes.push(`save ${id}`), rows.set(id, saved)),
      move: (id, position) => (writes.push(`move ${id}`), rows.set(id, { ...rows.get(id)!, position })),
      delete: (id) => (writes.push(`delete ${id}`), rows.delete(id)),
    };
  });
  afterEach(() => {
    MusicManager.keep();
    MusicManager.destroy("g1");
    MusicManager.destroy("g2");
  });

  it("takes back the queue of each guild, shown before the bot joins", () => {
    rows.set("g1", queue());
    MusicManager.keep(store);
    const state = MusicManager.state("g1")!;
    assert.equal(state.playing?.title, "A");
    assert.equal(state.position, 90);
    assert.equal(state.paused, true);
    assert.equal(state.connected, false);
    assert.deepEqual(state.queue.map(({ title }) => title), ["B"]);
    MusicManager.save();
    assert.deepEqual(rows.get("g1"), queue());
  });

  it("writes only what changed", () => {
    rows.set("g1", queue());
    MusicManager.keep(store);
    const { player } = MusicManager.get("g1");
    MusicManager.save();
    writes = [];
    MusicManager.save();
    assert.deepEqual(writes, []);
    (player as any).heldAt = 95;
    MusicManager.save();
    player.enqueue([{ url: "https://youtu.be/c", title: "C" }]);
    MusicManager.save();
    assert.deepEqual(writes, ["move g1", "save g1"]);
    assert.equal(rows.get("g1")!.position, 95);
    assert.equal(rows.get("g1")!.songs.length, 2);
  });

  it("forgets the queue once stopped or left, even before the first save", () => {
    rows.set("g1", queue()).set("g2", queue());
    MusicManager.keep(store);
    MusicManager.get("g1").player.stop();
    MusicManager.save();
    MusicManager.destroy("g2");
    assert.equal(rows.size, 0);
  });

  it("saves the other guilds when one cannot be saved", () => {
    rows.set("g1", queue()).set("g2", queue());
    const { save } = store;
    store.save = (id, saved) => {
      if (id === "g1") throw new Error("disk full");
      save(id, saved);
    };
    MusicManager.keep(store);
    MusicManager.save();
    assert.deepEqual(writes, ["save g2"]);
  });

  it("goes on playing only once the bot is in the channel", async () => {
    rows.set("g1", queue());
    MusicManager.keep(store);
    const session = MusicManager.get("g1");
    let resumed = 0;
    session.player.resume = async () => void resumed++;
    session.connection.connect = async () => "no permission";
    assert.equal(await session.join({} as never), "no permission");
    assert.equal(resumed, 0);
    session.connection.connect = async () => undefined;
    assert.equal(await session.join({} as never), undefined);
    assert.equal(resumed, 1);
  });
});
