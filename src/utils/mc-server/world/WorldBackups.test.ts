import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SaveError } from "../WorldSave";
import { readWorldFile, writeWorldFile } from "./WorldFile";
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
    worlds = new WorldService(root, () => running, () => orphan);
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

  it("keeps the file of the world when the backup is older than it", async () => {
    await worlds.backup("survival", 5);
    await tick();
    const dir = path.join(root, "survival");
    writeWorldFile(dir, { name: "Main", version: "1.20.1" });
    await worlds.backup("survival", 5);
    writeWorldFile(dir, { version: "1.21.4" });
    const [withFile, without] = worlds.backups("survival");

    await worlds.restore("survival", without.id);
    assert.deepEqual(readWorldFile(dir).meta, { name: "Main", version: "1.21.4" });
    await worlds.restore("survival", withFile.id);
    assert.equal(readWorldFile(dir).meta.version, "1.20.1", "the version the backup was saved with");
  });

  it("puts the world back when a restore fails, and can restore it again", async () => {
    await worlds.backup("survival", 5);
    const [{ id }] = worlds.backups("survival");
    save("second");
    const { rename } = fs.promises;
    fs.promises.rename = async (from, to) => {
      if (to === path.join(root, "survival")) throw new Error("EPERM");
      return rename(from, to);
    };
    try {
      await assert.rejects(worlds.restore("survival", id), /EPERM/);
    } finally {
      fs.promises.rename = rename;
    }
    assert.equal(read(), "second");

    // Left by a bot killed during a restore
    fs.mkdirSync(path.join(root, ".restoring-survival"));
    fs.writeFileSync(path.join(root, ".restoring-survival", "level.dat"), "half");
    assert.equal(typeof (await worlds.restore("survival", id)), "object");
    assert.equal(read(), "first");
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

  describe("of the running world", () => {
    let controller: AbortController;
    let during: () => void;

    beforeEach(() => {
      controller = new AbortController();
      during = () => {};
      running = "survival";
      worlds = new WorldService(root, () => running, () => orphan, async (work) => {
        during();
        return work(controller.signal);
      });
    });

    it("copies it once saved, without the lock of the server", async () => {
      fs.writeFileSync(path.join(root, "survival", "session.lock"), "x");
      during = () => save("saved");
      assert.equal(await worlds.backup("survival", 5), undefined);
      const [{ id, auto }] = worlds.backups("survival");
      assert.equal(auto, false);
      const copy = path.join(root, ".backups", "survival", id);
      assert.deepEqual(fs.readdirSync(copy), ["level.dat"]);
      assert.equal(fs.readFileSync(path.join(copy, "level.dat"), "utf8"), "saved");
    });

    it("leaves nothing of a copy dropped by the server stopping", async () => {
      const copies = path.join(root, ".backups", "survival");
      let checks = 0;
      let partial: string[] = [];
      // In the middle of the copy: the folder is made, not its files
      controller.signal.throwIfAborted = () => {
        if (++checks < 2) return;
        partial = fs.readdirSync(copies);
        throw new SaveError("The server stopped");
      };
      assert.equal(await worlds.backup("survival", 5), "The server stopped");
      assert.equal(partial.length, 1);
      assert.deepEqual(worlds.backups("survival"), []);
      assert.deepEqual(fs.readdirSync(copies), []);
      assert.equal(worlds.isBusy("survival"), false);
    });

    it("tries again when a player file is replaced during the copy", async () => {
      let checks = 0;
      controller.signal.throwIfAborted = () => {
        if (++checks === 2) throw Object.assign(new Error("gone"), { code: "ENOENT" });
      };
      assert.equal(await worlds.backup("survival", 5), undefined);
      assert.equal(worlds.backups("survival").length, 1);
    });

    it("tells a failure of the copy", async () => {
      during = () => controller.abort(new Error("disk full"));
      await assert.rejects(worlds.backup("survival", 5), /disk full/);
    });

    it("does not restore it", async () => {
      await worlds.backup("survival", 5);
      const [{ id }] = worlds.backups("survival");
      assert.match(String(await worlds.restore("survival", id)), /stop the server/i);
    });
  });

  it("prunes the automatic backups apart from the others", async () => {
    for (const auto of [false, false, true, true, true]) {
      await worlds.backup("survival", 2, auto);
      await tick();
    }
    assert.deepEqual(worlds.backups("survival").map(({ auto }) => auto), [true, true, false, false]);
    assert.ok(worlds.backups("survival").every(({ time }) => !Number.isNaN(time.getTime())));

    await worlds.backup("survival", 1);
    assert.deepEqual(worlds.backups("survival").map(({ auto }) => auto), [false, true, true]);
    await worlds.restore("survival", worlds.backups("survival")[1].id);
    assert.equal(read(), "first");
  });

  it("backs up a stopped world after its own copy, not waiting for the others", async () => {
    fs.mkdirSync(path.join(root, "other"));
    fs.writeFileSync(level("other"), "other");
    let order = "";
    const other = worlds.backup("other", 5).then(() => (order += "other "));
    const stopped = worlds.backupStopped("survival", 5);
    assert.equal(worlds.isBusy("survival"), true, "blocked at once");
    assert.equal(await stopped, undefined);
    await other;

    await tick();
    const live = worlds.backup("survival", 3, true);
    assert.equal(await worlds.backupStopped("survival", 5), undefined);
    await live;
    assert.equal(worlds.backups("survival").length, 3);
  });

  it("removes what a killed bot left of a copy", async () => {
    const left = path.join(root, ".backups", "survival", ".partial-old");
    fs.mkdirSync(left, { recursive: true });
    await worlds.backup("survival", 0);
    assert.equal(fs.existsSync(left), false);
    assert.equal(worlds.backups("survival").length, 1);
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
