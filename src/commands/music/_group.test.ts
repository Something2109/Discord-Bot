import assert from "node:assert/strict";
import { Player } from "../../utils/music/Player";
import { panel, queuePage } from "./_group";

describe("music panels", () => {
  const song = (n: number) => ({ title: `Song ${n}`, url: `https://youtu.be/${n}` });

  /** A player with only what the panels read. */
  const fakePlayer = (state: Partial<Player>) =>
    ({ current: undefined, list: [], isPaused: false, isLooping: false, ...state }) as Player;

  const labels = (reply: ReturnType<typeof panel>) =>
    reply.buttons?.map((button) => `${button.label}=${button.command}${button.disabled ? " (off)" : ""}`);

  describe("panel", () => {
    it("shows the song playing and the next ones", () => {
      const reply = panel(
        fakePlayer({ current: song(1), list: [2, 3, 4, 5].map((n) => ({ ...song(n), id: n })) }),
        "Music player"
      );
      assert.deepEqual(reply.fields, [
        { name: "Now playing", value: "Song 1\nhttps://youtu.be/1" },
        { name: "Next (4 in the queue)", value: "1. Song 2\n2. Song 3\n3. Song 4" },
        { name: "Loop", value: "Off" },
      ]);
      assert.deepEqual(labels(reply), [
        "⏸ Pause=music pause",
        "⏭ Skip=music skip",
        "⏹ Stop=music stop",
        "🔁 Loop off=music loop",
        "📃 Queue=music list",
      ]);
    });

    it("shows how far the song is", () => {
      const at = (length?: number) =>
        panel(fakePlayer({ current: { ...song(1), length }, position: 90.4 }), "").fields?.[0].name;
      assert.equal(at(3723), "Now playing (1:30 / 1:02:03)");
      assert.equal(at(), "Now playing (1:30)");
    });

    it("turns the buttons into their opposite while paused and looping", () => {
      const reply = panel(
        fakePlayer({ current: song(1), isPaused: true, isLooping: true }),
        ""
      );
      assert.equal(reply.fields?.[0].name, "Paused");
      assert.deepEqual(labels(reply)?.slice(0, 1), ["▶ Resume=music unpause"]);
      assert.deepEqual(labels(reply)?.slice(3, 4), ["🔁 Loop on=music unloop"]);
    });

    it("turns off the buttons that need a song", () => {
      const reply = panel(fakePlayer({}), "");
      assert.equal(reply.fields?.[0].value, "Nothing");
      assert.deepEqual(labels(reply)?.slice(0, 3), [
        "⏸ Pause=music pause (off)",
        "⏭ Skip=music skip (off)",
        "⏹ Stop=music stop (off)",
      ]);
    });
  });

  describe("queuePage", () => {
    const queue = Array.from({ length: 23 }, (_, i) => ({ ...song(i + 1), id: 500 + i }));

    it("shows a page with buttons to turn the pages", () => {
      const reply = queuePage(fakePlayer({ list: queue }), 2);
      assert.equal(reply.description, "Queue, page 2 of 3:");
      assert.equal(reply.fields?.length, 10);
      assert.equal(reply.fields?.[0].name, "11. Song 11");
      assert.deepEqual(
        reply.buttons?.map((button) => [button.command, !!button.disabled]),
        [
          ["music list 1", false],
          ["music list 3", false],
          ["music shuffle", false],
          ["music panel", false],
        ]
      );
      assert.equal(reply.select?.command, "music remove");
      assert.deepEqual(reply.select?.choices[0], { name: "11. Song 11", value: "#510" });
    });

    it("keeps the page inside the queue and turns off the ends", () => {
      const last = queuePage(fakePlayer({ list: queue }), 99);
      assert.equal(last.description, "Queue, page 3 of 3:");
      assert.equal(last.fields?.length, 3);
      assert.equal(last.buttons?.[1].disabled, true);

      const first = queuePage(fakePlayer({ list: queue }), -1);
      assert.equal(first.description, "Queue, page 1 of 3:");
      assert.equal(first.buttons?.[0].disabled, true);
    });

    it("explains an empty queue without a menu", () => {
      const reply = queuePage(fakePlayer({}));
      assert.equal(reply.description, "The queue is empty");
      assert.deepEqual(reply.select?.choices, []);
      assert.equal(reply.buttons?.find(({ command }) => command === "music shuffle")?.disabled, true);
    });
  });
});
