import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { importJson } from "./JsonImport";
import { SentenceList, WordList } from "./Lists";
import { SqliteStore } from "./Store";
import { SqliteWorldRepository } from "./SqliteWorldRepository";

describe("importJson", () => {
  let root: string;
  let store: SqliteStore;

  const write = (guildId: string, file: string, data: unknown) => {
    fs.mkdirSync(path.join(root, guildId), { recursive: true });
    fs.writeFileSync(
      path.join(root, guildId, file),
      typeof data === "string" ? data : JSON.stringify(data)
    );
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "json-import-"));
    store = new SqliteStore(":memory:");
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it("imports the lists of a guild and moves its folder to the backup", () => {
    write("111", "banned-word.json", [
      { word: "bad", list: [{ id: "u1", count: 3 }] },
    ]);
    write("111", "warning-sentence.json", ["Watch it"]);
    write("111", "world.json", [{ name: "Survival", value: "w1" }]);

    importJson(store, root);

    assert.deepEqual(store.guildIds, ["111"]);
    assert.deepEqual(new WordList(store, "111").ranking("bad"), [
      { id: "u1", count: 3 },
    ]);
    assert.equal(new SentenceList(store, "111").get()?.sentence, "Watch it");
    assert.deepEqual(new SqliteWorldRepository(store).get("w1"), {
      folder: "w1",
      name: "Survival",
      description: "",
      guilds: ["111"],
    });
    assert.ok(!fs.existsSync(path.join(root, "111")));
    assert.ok(fs.existsSync(path.join(root, "json-backup", "111")));
  });

  it("imports a guild with only some of the files", () => {
    write("222", "warning-sentence.json", ["Only this"]);
    importJson(store, root);
    assert.equal(new SentenceList(store, "222").get()?.sentence, "Only this");
  });

  it("leaves a broken guild folder in place and imports nothing of it", () => {
    write("333", "banned-word.json", [{ word: "bad", list: [] }]);
    write("333", "warning-sentence.json", "{ not json");

    importJson(store, root);

    assert.deepEqual(store.guildIds, []);
    assert.ok(fs.existsSync(path.join(root, "333")));
  });

  it("only takes the folders named like a guild id", () => {
    write("not-a-guild", "warning-sentence.json", ["x"]);
    importJson(store, root);
    assert.deepEqual(store.guildIds, []);
  });

  it("does nothing without a database folder", () => {
    assert.doesNotThrow(() => importJson(store, path.join(root, "missing")));
  });
});
