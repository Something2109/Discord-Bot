import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SqliteStore } from "./Store";
import { LegacyWorlds } from "./LegacyWorlds";

describe("LegacyWorlds", () => {
  function setup() {
    const store = new SqliteStore(":memory:");
    store.addGuild("g1");
    store.addGuild("g2");
    store.db.exec(`
      INSERT INTO world_info (folder, name, description) VALUES ('w1', 'One', 'desc'), ('w2', 'Two', '');
      INSERT INTO world_access (guild_id, folder) VALUES ('g2', 'w1'), ('g1', 'w1');
    `);
    return { store, worlds: new LegacyWorlds(store) };
  }

  it("reads the old worlds with their guilds", () => {
    const { worlds } = setup();
    assert.deepEqual(worlds.all(), [
      { folder: "w1", name: "One", description: "desc", guilds: ["g1", "g2"] },
      { folder: "w2", name: "Two", description: "", guilds: [] },
    ]);
  });

  it("removing a guild removes its access", () => {
    const { store, worlds } = setup();
    store.removeGuild("g1");
    assert.deepEqual(worlds.all()[0].guilds, ["g2"]);
  });

  it("migrates the old world table with a name per guild", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "world-repo-"));
    const file = path.join(dir, "bot.sqlite");
    try {
      const old = new DatabaseSync(file);
      old.exec(`
        CREATE TABLE guild (id TEXT PRIMARY KEY);
        CREATE TABLE world (guild_id TEXT, name TEXT, folder TEXT, PRIMARY KEY (guild_id, folder));
        INSERT INTO guild VALUES ('g1'), ('g2');
        INSERT INTO world VALUES ('g1', 'Alpha', 'w1'), ('g2', 'Beta', 'w1'), ('g2', 'Other', 'w2');
      `);
      old.close();

      const store = new SqliteStore(file);
      assert.deepEqual(new LegacyWorlds(store).all(), [
        { folder: "w1", name: "Alpha", description: "", guilds: ["g1", "g2"] },
        { folder: "w2", name: "Other", description: "", guilds: ["g2"] },
      ]);
      const oldTable = store.db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'world'").get();
      assert.equal(oldTable, undefined);
      store.db.close();

      // Opening it again does not migrate twice
      const again = new SqliteStore(file);
      assert.equal(new LegacyWorlds(again).all().length, 2);
      again.db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
