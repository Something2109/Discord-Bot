import assert from "node:assert/strict";
import type { SavedQueue } from "../music/MusicManager";
import { SavedQueues } from "./SavedQueues";
import { SqliteStore } from "./Store";

describe("SavedQueues", () => {
  const queue: SavedQueue = {
    playing: { url: "https://youtu.be/a", title: "Bài \"A\"", length: 300 },
    position: 90,
    looping: true,
    songs: [{ url: "https://youtu.be/b", title: "B" }],
  };
  let store: SqliteStore;
  let queues: SavedQueues;

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild("g1");
    store.addGuild("g2");
    queues = new SavedQueues(store);
  });
  afterEach(() => store.db.close());

  it("gives back the queue of each guild, replaced or moved since", () => {
    queues.save("g1", { position: 0, looping: false, songs: [] });
    queues.save("g1", queue);
    queues.save("g2", queue);
    queues.move("g2", 120);
    assert.deepEqual([...queues.all()], [["g1", queue], ["g2", { ...queue, position: 120 }]]);
  });

  it("forgets a queue deleted, or of a guild removed", () => {
    queues.save("g1", queue);
    queues.save("g2", queue);
    queues.delete("g1");
    store.removeGuild("g2");
    assert.equal(queues.all().size, 0);
  });
});
