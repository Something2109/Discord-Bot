import assert from "node:assert/strict";
import { MusicManager, QueueStore, SavedQueue } from "./MusicManager";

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
