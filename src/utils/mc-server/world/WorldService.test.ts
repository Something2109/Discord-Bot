import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SqliteStore } from "../../database/Store";
import { SqliteWorldRepository } from "../../database/SqliteWorldRepository";
import { WorldService } from "./WorldService";

describe("WorldService", () => {
  let root: string;
  let running: string | undefined;
  let worlds: WorldService;
  let repository: SqliteWorldRepository;

  function makeWorld(folder: string) {
    fs.mkdirSync(path.join(root, folder), { recursive: true });
    fs.writeFileSync(path.join(root, folder, "level.dat"), "");
  }

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "worlds-"));
    running = undefined;
    const store = new SqliteStore(":memory:");
    store.addGuild("g1");
    store.addGuild("g2");
    repository = new SqliteWorldRepository(store);
    worlds = new WorldService(root, repository, () => running);
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it("tells how to get a world to start when there is none", () => {
    assert.match(String(worlds.choose("world")), /world new/);
    assert.match(String(worlds.choose("world", "g1")), /bot owner/);

    makeWorld("survival");
    assert.match(String(worlds.choose("world", "g1")), /world allow/);
  });

  it("starts the last world if allowed, else the first one available", () => {
    makeWorld("creative");
    makeWorld("survival");
    worlds.allow("g1", "survival");

    const chosen = (last: string, guildId?: string) => (worlds.choose(last, guildId) as { folder: string }).folder;
    assert.equal(chosen("survival"), "survival");
    assert.equal(chosen("gone"), "creative");
    assert.equal(chosen("creative", "g1"), "survival");
  });

  it("lists the world folders of the disk with their status", () => {
    makeWorld("survival");
    fs.mkdirSync(path.join(root, "fresh"));
    fs.mkdirSync(path.join(root, "junk"));
    fs.writeFileSync(path.join(root, "junk", "notes.txt"), "not a world");
    fs.mkdirSync(path.join(root, ".trash"));
    repository.save({ folder: "gone", name: "Gone", description: "" });

    const list = worlds.list();
    assert.deepEqual(
      list.map((world) => [world.folder, world.status]),
      [
        ["fresh", "new"],
        ["gone", "missing"],
        ["survival", "ready"],
      ]
    );
    assert.ok(list.find((world) => world.folder === "survival")?.modified);
  });

  it("a world without information is named after its folder", () => {
    makeWorld("survival");
    const world = worlds.get("survival");
    assert.equal(world?.name, "survival");
    assert.deepEqual(world?.guilds, []);
  });

  it("only lists the worlds of a guild when asked, none for an empty guild", () => {
    makeWorld("a");
    makeWorld("b");
    worlds.allow("g1", "a");

    assert.deepEqual(worlds.list("g1").map((w) => w.folder), ["a"]);
    assert.deepEqual(worlds.list("g2"), []);
    assert.deepEqual(worlds.list(""), []);
    assert.equal(worlds.list().length, 2);
  });

  it("finds a world by folder, name or a unique part", () => {
    makeWorld("w1");
    makeWorld("w2");
    worlds.rename("w1", "Survival Season 2");
    worlds.rename("w2", "Creative");

    assert.equal((worlds.find("w2") as any).folder, "w2");
    assert.equal((worlds.find("creative") as any).folder, "w2");
    assert.equal((worlds.find("season") as any).folder, "w1");
    assert.match(worlds.find("w") as string, /More than one world/);
    assert.match(worlds.find("zzz") as string, /No world matches/);
    // Restricted to the worlds of a guild
    assert.match(worlds.find("creative", "g1") as string, /No world matches/);
  });

  it("rename, describe and allow keep the other information", () => {
    makeWorld("w1");
    worlds.rename("w1", "One");
    worlds.describe("w1", "The first world");
    worlds.allow("g1", "w1");

    const world = worlds.get("w1");
    assert.equal(world?.name, "One");
    assert.equal(world?.description, "The first world");
    assert.deepEqual(world?.guilds, ["g1"]);
    assert.equal(worlds.canUse("g1", "w1"), true);
    assert.equal(worlds.canUse("g2", "w1"), false);
    assert.equal(worlds.canUse(undefined, "w1"), false);

    assert.equal(worlds.deny("g1", "w1"), true);
    assert.equal(worlds.canUse("g1", "w1"), false);
  });

  it("suggests the matching worlds that have a folder", () => {
    makeWorld("w1");
    makeWorld("w2");
    worlds.rename("w1", "Survival");
    repository.save({ folder: "gone", name: "Survival old", description: "" });

    assert.deepEqual(worlds.suggest("surv"), [
      { name: "Survival (w1)", value: "w1" },
    ]);
    assert.deepEqual(worlds.suggest("w2"), [{ name: "w2", value: "w2" }]);
  });

  it("creates an empty world folder and refuses bad or used names", () => {
    const world = worlds.create("skyblock", "Sky Block");
    assert.equal(typeof world, "object");
    assert.equal(worlds.get("skyblock")?.status, "new");
    assert.equal(worlds.get("skyblock")?.name, "Sky Block");

    assert.match(worlds.create("skyblock") as string, /already exists/);
    assert.match(worlds.create("../escape") as string, /can only have/);
    assert.match(worlds.create(".hidden") as string, /can only have/);
  });

  it("moves a world to the trash and refuses the running one", () => {
    makeWorld("w1");
    worlds.allow("g1", "w1");

    running = "w1";
    assert.match(worlds.trash("w1") as string, /Stop the server/);
    assert.equal(worlds.get("w1")?.running, true);

    running = undefined;
    const result = worlds.trash("w1") as { movedTo?: string };
    assert.ok(result.movedTo && fs.existsSync(result.movedTo));
    assert.equal(worlds.get("w1"), undefined);
    assert.equal(repository.get("w1"), undefined);
    // The trash is not listed as a world
    assert.deepEqual(worlds.list(), []);
  });

  it("measures the size of a world", () => {
    makeWorld("w1");
    fs.mkdirSync(path.join(root, "w1", "region"));
    fs.writeFileSync(path.join(root, "w1", "region", "r.0.0.mca"), "x".repeat(100));
    assert.equal(worlds.size("w1"), 100);
  });
});
