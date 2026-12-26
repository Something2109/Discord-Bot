import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AnyCommand } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { MusicManager } from "../../utils/music/MusicManager";
import off from "./autoplay/off";
import on from "./autoplay/on";
import show from "./autoplay/show";

const G1 = "111111111111111111";
const G2 = "222222222222222222";

describe("music autoplay", () => {
  let folder: string;
  const run = async (command: AnyCommand, options = {}, guildId = G1) =>
    String(await command.run({ source: "cli", guildId, options } as never));
  const song = (title: string) => ({ url: `https://youtu.be/${title}`, title });
  const save = (name: string, ...titles: string[]) =>
    Database.get(G1)!.playlists.save(name, titles.map(song), true);
  /** The titles picked, each one counted as played. */
  const picks = (count: number) =>
    Array.from({ length: count }, () => {
      const picked = Database.autoplay.pick(G1)!;
      Database.songPlays.add(G1, picked, Date.now());
      return picked.title;
    });

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "autoplay-"));
    Database.use(folder);
    Database.add(G1);
    Database.add(G2);
  });
  afterEach(() => {
    MusicManager.destroy(G1);
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("is off until turned on, for each server", async () => {
    save("mix", "A");
    assert.equal(await run(show), "Autoplay is off");
    assert.equal(Database.autoplay.pick(G1), undefined);
    assert.match(await run(on), /all the saved playlists/);
    assert.match(await run(show), /is on, with all/);
    assert.equal(await run(show, {}, G2), "Autoplay is off");
    assert.match(await run(off), /is off/);
    assert.match(await run(off), /already off/);
  });

  it("refuses without a playlist, or with an unknown one", async () => {
    assert.match(await run(on), /Save a playlist first/);
    save("mix", "A");
    assert.match(await run(on, { playlist: "rock" }), /No playlist named rock/);
    assert.equal(Database.autoplay.get(G1), undefined);
  });

  it("takes only the playlist chosen, and the others once it is removed", async () => {
    save("mix", "A");
    save("rock", "B", "C");
    await run(on, { playlist: "rock" });
    assert.deepEqual([...new Set(picks(10))].sort(), ["B", "C"]);
    Database.get(G1)!.playlists.remove("rock");
    assert.deepEqual(picks(2), ["A", "A"]);
    Database.get(G1)!.playlists.remove("mix");
    assert.equal(Database.autoplay.pick(G1), undefined);
  });

  it("does not play a song again before half of the others", async () => {
    save("mix", "A", "B", "C", "D", "E", "F");
    await run(on);
    const played = picks(60);
    played.forEach((title, i) => assert.ok(!played.slice(Math.max(0, i - 3), i).includes(title), `${title} at ${i}`));
    assert.equal(new Set(played).size, 6);
  });

  it("starts at once when the bot is in a channel with nothing to play", async () => {
    save("mix", "A");
    const { player, connection } = MusicManager.get(G1);
    (player as any).library = { stream: () => new Promise(() => {}) };
    const playing = () => player.current?.title;
    await run(on);
    assert.equal(playing(), undefined, "not in a channel");
    Object.defineProperty(connection, "connected", { value: true });
    await run(on);
    assert.equal(playing(), "A");
  });
});
