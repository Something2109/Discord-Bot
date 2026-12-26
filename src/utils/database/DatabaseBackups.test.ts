import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DatabaseBackups, KEPT } from "./DatabaseBackups";
import { Database } from "./Database";
import { SqliteStore, VERSION } from "./Store";

describe("DatabaseBackups", () => {
  let folder: string;
  let file: string;
  let backups: DatabaseBackups;

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "database-backups-"));
    file = path.join(folder, "bot.sqlite");
    backups = new DatabaseBackups(file);
  });
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  const age = (backup: string, hours: number) => {
    const time = new Date(Date.now() - hours * 3600_000);
    fs.utimesSync(backup, time, time);
  };
  const versionOf = (backup: string) => {
    const db = new DatabaseSync(backup, { readOnly: true });
    try {
      return db.prepare("PRAGMA user_version").get()!.user_version;
    } finally {
      db.close();
    }
  };

  it("copies what the running bot saved, into a file the bot can open", () => {
    const store = new SqliteStore(file);
    try {
      store.addGuild("g1");
      backups.daily();
    } finally {
      store.db.close();
    }
    const copy = new SqliteStore(backups.list()[0]);
    try {
      assert.deepEqual(copy.guildIds, ["g1"]);
    } finally {
      copy.db.close();
    }
  });

  it("backs up once a day, however often the bot starts", () => {
    new SqliteStore(file).db.close();
    backups.beforeOpen(VERSION);
    const [first] = backups.list();
    backups.beforeOpen(VERSION);
    backups.daily();
    assert.deepEqual(backups.list(), [first]);

    age(first, 25);
    backups.daily();
    assert.equal(backups.list().length, 2);
  });

  it("backs up the old tables before they are updated, even after a backup today", () => {
    new SqliteStore(file).db.close();
    backups.daily();
    const old = new DatabaseSync(file);
    old.exec(`PRAGMA user_version = ${VERSION - 1}`);
    old.close();

    backups.beforeOpen(VERSION);
    assert.deepEqual(backups.list().map(versionOf), [VERSION - 1, VERSION]);
  });

  it("keeps the newest backups, and the files that are not backups", () => {
    new SqliteStore(file).db.close();
    const kept = path.join(folder, "backups");
    fs.mkdirSync(kept);
    fs.writeFileSync(path.join(kept, "mine.sqlite"), "");
    for (let day = 1; day <= KEPT; day++) {
      const name = path.join(kept, `bot-2026-01-0${day}T00-00-00-000Z.sqlite`);
      fs.writeFileSync(name, "");
      age(name, 48);
    }
    backups.daily();
    const names = fs.readdirSync(kept);
    assert.equal(backups.list().length, KEPT);
    assert.ok(!names.includes("bot-2026-01-01T00-00-00-000Z.sqlite"));
    assert.ok(names.includes("bot-2026-01-02T00-00-00-000Z.sqlite"));
    assert.ok(names.includes("mine.sqlite"));
  });

  it("keeps the good backups and leaves nothing half made when the file is broken", () => {
    new SqliteStore(file).db.close();
    backups.daily();
    const [good] = backups.list();
    age(good, 25);
    fs.writeFileSync(file, "not a database at all".repeat(100));

    assert.doesNotThrow(() => backups.beforeOpen(VERSION));
    assert.deepEqual(fs.readdirSync(path.join(folder, "backups")), [path.basename(good)]);
  });

  it("is made by the database before it opens, and not for a new one", () => {
    try {
      Database.use(folder);
      Database.add("g1");
      assert.deepEqual(backups.list(), []);
      (Database as any).sqlite.db.close();

      Database.use(folder);
      assert.deepEqual(Database.guildList, ["g1"]);
      assert.equal(backups.list().length, 1);
    } finally {
      (Database as any).sqlite?.db.close();
      Database.use(path.join(".", "database"));
    }
  });

  it("knows the version of the tables", () => {
    new SqliteStore(file).db.close();
    assert.equal(versionOf(file), VERSION);
  });
});
