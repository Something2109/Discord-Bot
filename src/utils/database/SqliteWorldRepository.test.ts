import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SqliteStore } from "./Store";
import { SqliteWorldRepository } from "./SqliteWorldRepository";

describe("SqliteWorldRepository", () => {
  function setup() {
    const store = new SqliteStore(":memory:");
    store.addGuild("g1");
    store.addGuild("g2");
    return { store, repository: new SqliteWorldRepository(store) };
  }

  it("saves, updates and reads a world", () => {
    const { repository } = setup();
    repository.save({ folder: "w1", name: "One", description: "" });
    repository.save({ folder: "w1", name: "First", description: "desc" });

    assert.deepEqual(repository.get("w1"), {
      folder: "w1",
      name: "First",
      description: "desc",
      guilds: [],
    });
    assert.equal(repository.get("nope"), undefined);
  });

  it("allows and denies guilds", () => {
    const { repository } = setup();
    repository.save({ folder: "w1", name: "One", description: "" });

    assert.equal(repository.allow("g1", "w1"), true);
    assert.equal(repository.allow("g1", "w1"), false);
    repository.allow("g2", "w1");
    assert.deepEqual(repository.get("w1")?.guilds, ["g1", "g2"]);

    assert.equal(repository.deny("g1", "w1"), true);
    assert.equal(repository.deny("g1", "w1"), false);
    assert.deepEqual(repository.get("w1")?.guilds, ["g2"]);
  });

  it("moving a world keeps its guilds, removing it drops them", () => {
    const { store, repository } = setup();
    repository.save({ folder: "w1", name: "One", description: "" });
    repository.allow("g1", "w1");

    assert.equal(repository.move("w1", "w2"), true);
    assert.equal(repository.get("w1"), undefined);
    assert.deepEqual(repository.get("w2")?.guilds, ["g1"]);

    repository.remove("w2");
    assert.deepEqual(repository.all(), []);
    const access = store.db.prepare("SELECT * FROM world_access").all();
    assert.equal(access.length, 0);
  });

  it("removing a guild removes its access", () => {
    const { store, repository } = setup();
    repository.save({ folder: "w1", name: "One", description: "" });
    repository.allow("g1", "w1");

    store.removeGuild("g1");
    assert.deepEqual(repository.get("w1")?.guilds, []);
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
      const repository = new SqliteWorldRepository(store);
      assert.deepEqual(repository.all(), [
        { folder: "w1", name: "Alpha", description: "", guilds: ["g1", "g2"] },
        { folder: "w2", name: "Other", description: "", guilds: ["g2"] },
      ]);
      const oldTable = store.db
        .prepare("SELECT 1 FROM sqlite_master WHERE name = 'world'")
        .get();
      assert.equal(oldTable, undefined);
      store.db.close();

      // Opening it again does not migrate twice
      const again = new SqliteStore(file);
      assert.equal(new SqliteWorldRepository(again).all().length, 2);
      again.db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
