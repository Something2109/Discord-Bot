import assert from "node:assert/strict";
import { AudioPlayerStatus } from "@discordjs/voice";
import { Updater } from "../Updater";
import { Player } from "./Player";

describe("Player", () => {
  // A player checks that there is a key on creation, it is never used here
  const savedKey = process.env.YOUTUBE_API_KEY;
  before(() => {
    process.env.YOUTUBE_API_KEY = "test-key";
  });
  after(() => {
    if (savedKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = savedKey;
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

  it("tells the song playing, the loop and the pause", () => {
    const player = new Player();
    assert.equal(player.current, undefined);
    assert.equal(player.isPaused, false);
    player.loop();
    assert.equal(player.isLooping, true);
  });
});
