import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SqliteWorldRepository } from "../../database/SqliteWorldRepository";
import { SqliteStore } from "../../database/Store";
import { WorldService } from "./WorldService";

describe("World backups", () => {
  let root: string;
  let running: string | undefined;
  let orphan: number | undefined;
  let worlds: WorldService;

  const level = (folder = "survival") => path.join(root, folder, "level.dat");
  const read = () => fs.readFileSync(level(), "utf8");
  const save = (text: string) => fs.writeFileSync(level(), text);
  /** Two backups in the same millisecond would share their name. */
  const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "backups-"));
    running = undefined;
    orphan = undefined;
    fs.mkdirSync(path.join(root, "survival"));
    save("first");
    const repository = new SqliteWorldRepository(new SqliteStore(":memory:"));
    worlds = new WorldService(root, repository, () => running, () => orphan);
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it("copies a world and lists its backups, the newest first", async () => {
    assert.equal(await worlds.backup("survival", 5), undefined);
    await tick();
    save("second");
    assert.equal(await worlds.backup("survival", 5), undefined);

    const list = worlds.backups("survival");
    assert.equal(list.length, 2);
    assert.ok(list[0].time > list[1].time);
    assert.deepEqual(worlds.list().map((world) => world.folder), ["survival"]);
  });

  it("keeps only the newest backups, all of them with 0", async () => {
    for (let index = 0; index < 3; index++) {
      await worlds.backup("survival", 0);
      await tick();
    }
    assert.equal(worlds.backups("survival").length, 3);
    await worlds.backup("survival", 2);
    assert.equal(worlds.backups("survival").length, 2);
  });

  it("restores a backup, moving the current world to the trash", async () => {
    await worlds.backup("survival", 5);
    save("griefed");

    const result = await worlds.restore("survival", worlds.backups("survival")[0].id);
    assert.ok(typeof result !== "string");
    assert.equal(read(), "first");
    assert.equal(fs.readFileSync(path.join(result.movedTo!, "level.dat"), "utf8"), "griefed");
    assert.equal(worlds.backups("survival").length, 1);
  });

  it("restores a world whose folder is gone", async () => {
    await worlds.backup("survival", 5);
    fs.rmSync(path.join(root, "survival"), { recursive: true });

    await worlds.restore("survival", worlds.backups("survival")[0].id);
    assert.equal(read(), "first");
  });

  it("refuses the running world, an unknown backup and a server left running", async () => {
    await worlds.backup("survival", 5);
    const [{ id }] = worlds.backups("survival");

    assert.match(String(await worlds.restore("survival", "../../survival")), /no backup/i);
    running = "survival";
    assert.match((await worlds.backup("survival", 5))!, /stop the server/i);
    assert.match(String(await worlds.restore("survival", id)), /stop the server/i);
    running = undefined;
    orphan = 42;
    assert.match((await worlds.backup("survival", 5))!, /pid 42/);
  });

  it("refuses a world without save", async () => {
    fs.mkdirSync(path.join(root, "fresh"));
    assert.match((await worlds.backup("fresh", 5))!, /nothing to back up/i);
  });

  it("holds the world while it copies it", async () => {
    const copy = worlds.backup("survival", 5);
    assert.equal(worlds.isBusy("survival"), true);
    assert.match(String(worlds.trash("survival")), /being copied/i);
    assert.match((await worlds.backup("survival", 5))!, /being copied/i);

    await worlds.settled();
    assert.equal(worlds.isBusy("survival"), false);
    await copy;
  });
});
