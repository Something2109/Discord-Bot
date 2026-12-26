import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { KEPT } from "../database/DatabaseBackups";
import { WorldService } from "../mc-server/world/WorldService";
import { BackupMirror } from "./BackupMirror";

const GUILD = "111111111111111111";
const stamp = (day: number, auto = false) => `2026-01-0${day}T00-00-00-000Z${auto ? "-auto" : ""}`;
const database = (day: number) => `bot-${stamp(day)}.sqlite`;

describe("BackupMirror", () => {
  let root: string;
  let folder: string | undefined;
  let kept: number;
  let mirror: BackupMirror;

  const local = (...names: string[]) => path.join(root, "world", GUILD, ".backups", "survival", ...names);
  const copies = (...names: string[]) => path.join(root, "usb", "worlds", GUILD, "survival", ...names);
  const backup = (id: string) => {
    fs.mkdirSync(local(id, "region"), { recursive: true });
    fs.writeFileSync(local(id, "region", "r.0.0.mca"), id);
  };
  const list = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []);

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "mirror-"));
    folder = path.join(root, "usb");
    kept = 2;
    for (const name of ["usb", "database"]) fs.mkdirSync(path.join(root, name));
    mirror = new BackupMirror({
      folder: () => folder,
      worldRoot: path.join(root, "world"),
      worldsKept: () => kept,
      database: () => list(path.join(root, "database")).map((name) => path.join(root, "database", name)),
    });
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it("copies the whole backups of the worlds and the database, not the half made ones", async () => {
    backup(stamp(1));
    backup(stamp(2, true));
    backup(`.partial-${stamp(3)}`);
    fs.writeFileSync(path.join(root, "database", database(1)), "data");
    await mirror.tick();

    assert.deepEqual(list(copies()), [stamp(1), stamp(2, true)]);
    assert.equal(fs.readFileSync(copies(stamp(1), "region", "r.0.0.mca"), "utf8"), stamp(1));
    assert.equal(fs.readFileSync(path.join(root, "usb", "database", database(1)), "utf8"), "data");
  });

  it("keeps as many as the settings say, the newest, all of them with 0", async () => {
    for (const day of [1, 2, 3]) backup(stamp(day));
    await mirror.tick();
    assert.deepEqual(list(copies()), [stamp(2), stamp(3)]);
    backup(stamp(4));
    await mirror.tick();
    assert.deepEqual(list(copies()), [stamp(3), stamp(4)]);
    kept = 0;
    await mirror.tick();
    assert.deepEqual(list(copies()), [1, 2, 3, 4].map((day) => stamp(day)));
  });

  it("keeps the copies when the disk of the bot is lost", async () => {
    backup(stamp(1));
    fs.writeFileSync(path.join(root, "database", database(1)), "data");
    await mirror.tick();
    fs.rmSync(path.join(root, "world"), { recursive: true });
    fs.rmSync(path.join(root, "database", database(1)));
    await mirror.tick();
    assert.deepEqual(list(copies()), [stamp(1)]);

    // The first backup of a new world does not push out the old ones
    backup(stamp(5));
    await mirror.tick();
    assert.deepEqual(list(copies()), [stamp(1), stamp(5)]);
    assert.deepEqual(list(path.join(root, "usb", "database")), [database(1)]);
  });

  it("keeps the newest backups of the database, and the files that are not backups", async () => {
    const target = path.join(root, "usb", "database");
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, "mine.sqlite"), "");
    for (let day = 1; day <= KEPT; day++) fs.writeFileSync(path.join(target, database(day)), "");
    fs.writeFileSync(path.join(root, "database", database(8)), "");
    await mirror.tick();
    const names = list(target);
    assert.equal(names.length, KEPT + 1);
    assert.ok(names.includes("mine.sqlite") && names.includes(database(8)) && !names.includes(database(1)));
  });

  it("never makes the folder, and goes on once its disk is back", async () => {
    backup(stamp(1));
    fs.rmdirSync(folder!);
    await mirror.tick();
    assert.equal(fs.existsSync(folder!), false);
    fs.mkdirSync(folder!);
    await mirror.tick();
    assert.deepEqual(list(copies()), [stamp(1)]);
  });

  it("does nothing without a folder", async () => {
    backup(stamp(1));
    folder = undefined;
    await mirror.tick();
    assert.deepEqual(list(path.join(root, "usb")), []);
  });

  it("leaves nothing half made when a copy fails, copies the rest, and tries again", async () => {
    backup(stamp(1));
    fs.writeFileSync(path.join(root, "database", database(1)), "data");
    const { rename } = fs.promises;
    fs.promises.rename = async (from, to) => {
      if (String(to).endsWith(".sqlite")) throw new Error("disk full");
      return rename(from, to);
    };
    try {
      await mirror.tick();
    } finally {
      fs.promises.rename = rename;
    }
    assert.deepEqual(list(path.join(root, "usb", "database")), []);
    assert.deepEqual(list(copies()), [stamp(1)]);
    await mirror.tick();
    assert.deepEqual(list(path.join(root, "usb", "database")), [database(1)]);
  });

  it("holds the backup it reads: not pruned, and its world not moved", async () => {
    backup(stamp(1));
    const dir = path.join(root, "world", GUILD, "survival");
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, "level.dat"), "now");
    const worlds = new WorldService(path.join(root, "world"), () => undefined, () => undefined);
    const { rename } = fs.promises;
    let refused: unknown;
    fs.promises.rename = async (from, to) => {
      if (String(to) === copies(stamp(1))) {
        fs.promises.rename = rename;
        refused = worlds.move(`${GUILD}/survival`, "222222222222222222");
        await worlds.backup(`${GUILD}/survival`, 1);
        assert.ok(list(local()).includes(stamp(1)));
      }
      return rename(from, to);
    };
    try {
      await mirror.tick();
    } finally {
      fs.promises.rename = rename;
    }
    assert.match(String(refused), /being copied/);
    // Pruned by the next backup
    await worlds.backup(`${GUILD}/survival`, 1);
    assert.equal(list(local()).includes(stamp(1)), false);
  });
});
