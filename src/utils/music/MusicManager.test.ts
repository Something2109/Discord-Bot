import assert from "node:assert/strict";
import { MusicManager } from "./MusicManager";

describe("MusicManager state", () => {
  afterEach(() => MusicManager.destroy("g-state"));

  it("gives every song of the queue with its link and length", () => {
    const { player } = MusicManager.get("g-state");
    (player as any).queue = Array.from({ length: 25 }, (_, i) => ({
      url: `https://youtu.be/${i}`,
      title: `Song ${i}`,
      length: "61",
      id: 100 + i,
    }));

    const state = MusicManager.state("g-state")!;
    assert.equal(state.queue.length, 25);
    assert.deepEqual(state.queue[24], { url: "https://youtu.be/24", title: "Song 24", length: 61, id: 124 });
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
