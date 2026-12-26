import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SqliteLastWorlds } from "./LastWorlds";
import { PlaySessions } from "./PlaySessions";
import { SqliteStore, VERSION } from "./Store";

const G1 = "111111111111111111";
const G2 = "222222222222222222";
const survival = { guildId: G1, folder: "survival" };

describe("PlaySessions", () => {
  it("adds up the sessions of a guild, only the part inside the week and the month", () => {
    const store = new SqliteStore(":memory:");
    try {
      const sessions = new PlaySessions(store);
      const play = (world: typeof survival, player: string, start: number, end: number) =>
        sessions.extend(sessions.begin(world, player, start), end);
      play(survival, "Steve", 100, 400);
      play({ guildId: G1, folder: "creative" }, "Steve", 900, 1100);
      play(survival, "Alex", 950, 1950);
      play({ guildId: G2, folder: "survival" }, "Herobrine", 0, 9000);

      assert.deepEqual(sessions.totals(G1, 1000, 300), [
        { player: "Alex", week: 950, month: 1000, all: 1000, last: 1950 },
        { player: "Steve", week: 100, month: 300, all: 500, last: 1100 },
      ]);
    } finally {
      store.db.close();
    }
  });

  it("never shortens a session, like when the clock goes back", () => {
    const store = new SqliteStore(":memory:");
    try {
      const sessions = new PlaySessions(store);
      const id = sessions.begin(survival, "Steve", 100);
      sessions.extend(id, 500);
      sessions.extend(id, 50);
      assert.equal(sessions.totals(G1, 0, 0)[0].all, 400);
    } finally {
      store.db.close();
    }
  });

  it("is added to version 14, keeping what it has", () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "play-sessions-"));
    const file = path.join(folder, "bot.sqlite");
    try {
      const old = new SqliteStore(file);
      new SqliteLastWorlds(old).set("", `${G1}/survival`);
      old.db.exec(`
        DROP TABLE play_session;
        ALTER TABLE playlist_song DROP COLUMN picture;
        PRAGMA user_version = 14;
      `);
      old.db.close();

      const store = new SqliteStore(file);
      try {
        assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
        assert.equal(new SqliteLastWorlds(store).get(""), `${G1}/survival`);
        assert.deepEqual(new PlaySessions(store).totals(G1, 0, 0), []);
      } finally {
        store.db.close();
      }
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});
