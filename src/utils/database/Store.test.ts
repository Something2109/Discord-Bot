import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { WordList } from "./Lists";
import { SqliteStore } from "./Store";

describe("SqliteStore", () => {
  let folder: string;

  beforeEach(() => (folder = fs.mkdtempSync(path.join(os.tmpdir(), "store-"))));
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  it("keeps the words and counts of version 4, matched as before", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    old.db.exec(`
      ALTER TABLE banned_word DROP COLUMN anywhere;
      ALTER TABLE banned_word DROP COLUMN disguised;
      PRAGMA user_version = 4;
      INSERT INTO banned_word (guild_id, word) VALUES ('g1', 'bad');
      INSERT INTO word_count (guild_id, word, user_id, count) VALUES ('g1', 'bad', 'u1', 3);
    `);
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.deepEqual(new WordList(store, "g1").wordList(), [
        { word: "bad", count: 3, anywhere: false, disguised: false },
      ]);
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, 5);
    } finally {
      store.db.close();
    }
  });
});
