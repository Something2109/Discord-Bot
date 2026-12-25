import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LegacyWorld } from "../../database/LegacyWorlds";
import { moveOldWorlds } from "./moveOldWorlds";
import { WORLD_FILE, readWorldFile } from "./WorldFile";

const G1 = "111111111111111111";
const G2 = "222222222222222222";

type Calls = { log: string[]; warn: string[]; error: string[] };

const fakeLogger = () => {
  const calls: Calls = { log: [], warn: [], error: [] };
  return {
    calls,
    log: (message: string) => void calls.log.push(message),
    warn: (message: string) => void calls.warn.push(message),
    error: (_error: unknown, context?: string) => void calls.error.push(context ?? ""),
  };
};

describe("Moving the old worlds", () => {
  let dir: string;
  let root: string;
  let serverDir: string;
  let logger: ReturnType<typeof fakeLogger>;

  const makeWorld = (...parts: string[]) => {
    fs.mkdirSync(path.join(root, ...parts), { recursive: true });
    fs.writeFileSync(path.join(root, ...parts, "level.dat"), "level");
  };
  const world = (folder: string, guilds: string[]): LegacyWorld => ({
    folder,
    name: folder.toUpperCase(),
    description: `about ${folder}`,
    guilds,
  });

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "move-old-worlds-"));
    root = path.join(dir, "worlds");
    serverDir = path.join(dir, "server");
    fs.mkdirSync(serverDir, { recursive: true });
    fs.writeFileSync(path.join(serverDir, "whitelist.json"), "[]");
    fs.writeFileSync(path.join(serverDir, "server.properties"), "motd=shared\n");
    logger = fakeLogger();
  });

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("moves a world of one guild with its backups, lists and file", () => {
    makeWorld("survival");
    makeWorld(".backups", "survival", "20240101");
    const { lastWorld } = moveOldWorlds(root, {
      worlds: [{ folder: "survival", name: "S", description: "d", guilds: [G1] }],
      version: "1.21.4",
      lastFolder: "survival",
      serverDir,
      customJar: false,
    }, logger);
    assert.ok(fs.existsSync(path.join(root, G1, "survival", "level.dat")));
    assert.ok(fs.existsSync(path.join(root, G1, ".backups", "survival", "20240101", "level.dat")));
    assert.ok(fs.existsSync(path.join(root, G1, "whitelist.json")));
    assert.ok(!fs.existsSync(path.join(root, "survival")));
    assert.ok(!fs.existsSync(path.join(root, ".backups", "survival")));
    assert.deepEqual(readWorldFile(path.join(root, G1, "survival")).meta,
      { name: "S", description: "d", version: "1.21.4" });
    assert.equal(lastWorld, `${G1}/survival`);
    assert.deepEqual(logger.calls.error, []);
  });

  it("leaves a world of no guild or several guilds in place, with its file and a warning", () => {
    makeWorld("lonely");
    makeWorld("shared");
    const { lastWorld } = moveOldWorlds(root, {
      worlds: [world("lonely", []), world("shared", [G1, G2])],
      version: "1.20.1",
      lastFolder: "shared",
      serverDir,
      customJar: false,
    }, logger);
    for (const folder of ["lonely", "shared"]) {
      assert.ok(fs.existsSync(path.join(root, folder, "level.dat")));
      assert.deepEqual(readWorldFile(path.join(root, folder)).meta,
        { name: folder.toUpperCase(), description: `about ${folder}`, version: "1.20.1" });
      assert.ok(logger.calls.warn.some((message) => message.includes(folder)));
    }
    assert.ok(!fs.existsSync(path.join(root, G1)));
    assert.equal(lastWorld, "shared");
  });

  it("leaves a world with a guild id that is not one in place, with a warning", () => {
    makeWorld("odd");
    moveOldWorlds(root, { worlds: [world("odd", ["../x"])], serverDir, customJar: false }, logger);
    assert.ok(fs.existsSync(path.join(root, "odd", "level.dat")));
    assert.ok(logger.calls.warn.some((message) => message.includes("odd")));
    assert.ok(!fs.existsSync(path.join(dir, "x")));
  });

  it("gives a file to a world folder that no record names, and skips a record whose folder is gone", () => {
    makeWorld("unknown");
    moveOldWorlds(root, { worlds: [world("gone", [G1])], version: "1.21.4", serverDir, customJar: false }, logger);
    assert.deepEqual(readWorldFile(path.join(root, "unknown")).meta, { version: "1.21.4" });
    assert.ok(logger.calls.warn.some((message) => message.includes("unknown")));
    assert.ok(!fs.existsSync(path.join(root, G1)));
    assert.deepEqual(logger.calls.error, []);
  });

  it("writes no version with a custom jar", () => {
    makeWorld("survival");
    moveOldWorlds(root, {
      worlds: [world("survival", [G1])],
      version: "1.21.4",
      serverDir,
      customJar: true,
    }, logger);
    assert.deepEqual(readWorldFile(path.join(root, G1, "survival")).meta,
      { name: "SURVIVAL", description: "about survival" });
  });

  it("writes no version when none was saved", () => {
    makeWorld("survival");
    moveOldWorlds(root, { worlds: [world("survival", [])], serverDir, customJar: false }, logger);
    assert.deepEqual(readWorldFile(path.join(root, "survival")).meta,
      { name: "SURVIVAL", description: "about survival" });
  });

  it("does nothing more the second time", () => {
    makeWorld("survival");
    makeWorld("lonely");
    const old = {
      worlds: [world("survival", [G1]), world("lonely", [])],
      version: "1.21.4",
      lastFolder: "survival",
      serverDir,
      customJar: false,
    };
    moveOldWorlds(root, old, logger);
    const moved = path.join(root, G1, "survival", WORLD_FILE);
    const stayed = path.join(root, "lonely", WORLD_FILE);
    fs.writeFileSync(moved, "{\"version\":\"1.19\"}");
    fs.writeFileSync(stayed, "{\"version\":\"1.18\",\"name\":\"L\",\"description\":\"d\"}");
    logger = fakeLogger();
    const { lastWorld } = moveOldWorlds(root, old, logger);
    assert.equal(fs.readFileSync(moved, "utf8"), "{\"version\":\"1.19\"}");
    assert.equal(fs.readFileSync(stayed, "utf8"), "{\"version\":\"1.18\",\"name\":\"L\",\"description\":\"d\"}");
    assert.ok(fs.existsSync(path.join(root, G1, "survival", "level.dat")));
    assert.deepEqual(logger.calls.log, []);
    assert.deepEqual(logger.calls.error, []);
    assert.equal(lastWorld, `${G1}/survival`);
  });

  it("moves the backups left behind when the world was moved before", () => {
    makeWorld(G1, "survival");
    makeWorld(".backups", "survival", "20240101");
    const { lastWorld } = moveOldWorlds(root, {
      worlds: [world("survival", [G1])],
      lastFolder: "survival",
      serverDir,
      customJar: false,
    }, logger);
    assert.ok(fs.existsSync(path.join(root, G1, ".backups", "survival", "20240101", "level.dat")));
    assert.ok(!fs.existsSync(path.join(root, ".backups", "survival")));
    assert.ok(!fs.existsSync(path.join(root, G1, "survival", WORLD_FILE)));
    assert.deepEqual(logger.calls.error, []);
    assert.equal(lastWorld, `${G1}/survival`);
  });

  it("stops at a failed move and leaves the rest where it was", () => {
    makeWorld("survival");
    makeWorld("other");
    fs.mkdirSync(path.join(root, G1), { recursive: true });
    fs.writeFileSync(path.join(root, G1, "survival"), "in the way");
    const { lastWorld } = moveOldWorlds(root, {
      worlds: [world("survival", [G1]), world("other", [G2])],
      lastFolder: "other",
      serverDir,
      customJar: false,
    }, logger);
    assert.equal(logger.calls.error.length, 1);
    assert.ok(logger.calls.error[0].includes("survival"));
    assert.equal(fs.readFileSync(path.join(root, G1, "survival"), "utf8"), "in the way");
    assert.ok(fs.existsSync(path.join(root, "survival", "level.dat")));
    assert.ok(fs.existsSync(path.join(root, "other", "level.dat")));
    assert.ok(!fs.existsSync(path.join(root, G2)));
    assert.equal(lastWorld, "other");
  });

  it("keeps the backups at their old place when the new place is taken", () => {
    makeWorld("survival");
    makeWorld(".backups", "survival", "old");
    makeWorld(G1, ".backups", "survival", "new");
    moveOldWorlds(root, { worlds: [world("survival", [G1])], serverDir, customJar: false }, logger);
    assert.equal(logger.calls.error.length, 1);
    assert.ok(fs.existsSync(path.join(root, ".backups", "survival", "old", "level.dat")));
    assert.ok(fs.existsSync(path.join(root, G1, ".backups", "survival", "new", "level.dat")));
    assert.ok(fs.existsSync(path.join(root, "survival", "level.dat")));
  });

  it("fills only the fields missing from a file the world already has", () => {
    makeWorld("survival");
    fs.writeFileSync(path.join(root, "survival", WORLD_FILE), "{\"name\":\"Mine\"}");
    moveOldWorlds(root, { worlds: [world("survival", [G1])], version: "1.21.4", serverDir, customJar: false }, logger);
    assert.deepEqual(readWorldFile(path.join(root, G1, "survival")).meta,
      { name: "Mine", description: "about survival", version: "1.21.4" });
  });

  it("leaves a broken file as it is, with a warning", () => {
    makeWorld("survival");
    fs.writeFileSync(path.join(root, "survival", WORLD_FILE), "{broken");
    moveOldWorlds(root, { worlds: [world("survival", [G1])], version: "1.21.4", serverDir, customJar: false }, logger);
    assert.equal(fs.readFileSync(path.join(root, G1, "survival", WORLD_FILE), "utf8"), "{broken");
    assert.ok(logger.calls.warn.some((message) => message.includes("survival")));
  });

  it("leaves a world named like a file of the server at the root, with a warning", () => {
    makeWorld("mods");
    makeWorld("Config");
    moveOldWorlds(root, {
      worlds: [world("mods", [G1]), world("Config", [G1])],
      serverDir,
      customJar: false,
    }, logger);
    for (const folder of ["mods", "Config"]) {
      assert.ok(fs.existsSync(path.join(root, folder, "level.dat")));
      assert.ok(!fs.existsSync(path.join(root, G1, folder)));
      assert.ok(logger.calls.warn.some((message) => message.includes(folder)));
    }
    assert.deepEqual(logger.calls.error, []);
  });

  it("moves a world named like the id of its guild into its guild folder, with the other worlds", () => {
    makeWorld(G2);
    makeWorld("other");
    makeWorld(".backups", G2, "20240101");
    const old = { worlds: [world("other", [G2]), world(G2, [G2])], serverDir, customJar: false };
    moveOldWorlds(root, old, logger);
    assert.ok(fs.existsSync(path.join(root, G2, G2, "level.dat")));
    assert.ok(fs.existsSync(path.join(root, G2, ".backups", G2, "20240101", "level.dat")));
    assert.ok(fs.existsSync(path.join(root, G2, "other", "level.dat")));
    assert.ok(!fs.existsSync(path.join(root, G2, "level.dat")));
    assert.ok(!fs.existsSync(path.join(root, `.${G2}-moving`)));
    assert.deepEqual(logger.calls.error, []);

    // Nothing is left to say at the next start
    const again = fakeLogger();
    moveOldWorlds(root, old, again);
    assert.deepEqual(again.calls, { log: [], warn: [], error: [] });
  });

  it("finishes the move of a world named like its guild when the bot stopped in between", () => {
    makeWorld(`.${G2}-moving`);
    moveOldWorlds(root, { worlds: [world(G2, [G2])], serverDir, customJar: false }, logger);
    assert.ok(fs.existsSync(path.join(root, G2, G2, "level.dat")));
    assert.ok(!fs.existsSync(path.join(root, `.${G2}-moving`)));
    assert.deepEqual(logger.calls.error, []);
  });

  it("moves a world named like a guild id out of the way before the worlds of that guild", () => {
    makeWorld(G2);
    makeWorld("other");
    moveOldWorlds(root, { worlds: [world("other", [G2]), world(G2, [G1])], serverDir, customJar: false }, logger);
    assert.ok(fs.existsSync(path.join(root, G1, G2, "level.dat")));
    assert.ok(fs.existsSync(path.join(root, G2, "other", "level.dat")));
    assert.ok(!fs.existsSync(path.join(root, G2, "level.dat")));
    assert.deepEqual(logger.calls.error, []);
  });

  it("warns when the backups of a moved world are at both places", () => {
    makeWorld(G1, "survival");
    makeWorld(".backups", "survival", "old");
    makeWorld(G1, ".backups", "survival", "new");
    moveOldWorlds(root, { worlds: [world("survival", [G1])], serverDir, customJar: false }, logger);
    assert.ok(fs.existsSync(path.join(root, ".backups", "survival", "old", "level.dat")));
    assert.ok(logger.calls.warn.some((message) => message.includes("survival")));
  });
});
