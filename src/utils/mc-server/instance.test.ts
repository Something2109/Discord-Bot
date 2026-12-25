import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

describe("mc-server instance", function () {
  // A process of its own loads the bot modules, which takes a while
  this.timeout(60000);

  let folder: string;

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "instance-"));
    fs.mkdirSync(path.join(folder, "server"));
    fs.mkdirSync(path.join(folder, "worlds", "old"), { recursive: true });
    fs.writeFileSync(path.join(folder, "worlds", "old", "level.dat"), "");
    fs.writeFileSync(path.join(folder, "server", "server.properties"), "level-name=old\n");
  });
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  // The instance is made once per process: a new one, in the test folder, sees only the test files
  const run = (script: string) => {
    const result = spawnSync(process.execPath, ["-e", `${script}\nprocess.exit(0);`], {
      cwd: folder,
      env: {
        ...process.env,
        MC_DIR: path.join(folder, "server"),
        MC_WORLD_DIR: path.join(folder, "worlds"),
        INSTANCE: path.join(__dirname, "instance.js"),
        DATABASE: path.join(__dirname, "..", "database", "Database.js"),
      },
      encoding: "utf8",
    });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  };

  it("does not move the old worlds when it is loaded", () => {
    const { status, output } = run("require(process.env.INSTANCE);");
    assert.equal(status, 0, output);
    assert.equal(fs.existsSync(path.join(folder, "worlds", "old", "bot-world.json")), false);
  });

  it("moves the old worlds once asked, and picks the last world", () => {
    const { status, output } = run(`
      const instance = require(process.env.INSTANCE);
      instance.moveOldWorldsOnce();
      console.log("world=" + instance.server.world);
    `);
    assert.equal(status, 0, output);
    assert.ok(fs.existsSync(path.join(folder, "worlds", "old", "bot-world.json")), output);
    assert.match(output, /world=old\b/);
  });

  it("remembers the world of the move, so the console has one before the first start", () => {
    const { status, output } = run(`
      const instance = require(process.env.INSTANCE);
      const { Database } = require(process.env.DATABASE);
      instance.moveOldWorldsOnce();
      console.log("remembered=" + Database.lastWorlds.get(""));
    `);
    assert.equal(status, 0, output);
    assert.match(output, /remembered=old\b/);
  });

  it("keeps the bot running when the move fails", () => {
    const { status, output } = run(`
      const instance = require(process.env.INSTANCE);
      const { Database } = require(process.env.DATABASE);
      Object.defineProperty(Database, "legacyWorlds", { get: () => { throw new Error("broken table"); } });
      instance.moveOldWorldsOnce();
      console.log("still running");
    `);
    assert.equal(status, 0, output);
    assert.match(output, /broken table/);
    assert.match(output, /still running/);
  });

  it("keeps the bot running when the last world cannot be read, and picks the one of the move", () => {
    const { status, output } = run(`
      const instance = require(process.env.INSTANCE);
      const { Database } = require(process.env.DATABASE);
      Object.defineProperty(Database, "lastWorlds", { get: () => { throw new Error("broken last world"); } });
      instance.moveOldWorldsOnce();
      console.log("world=" + instance.server.world);
    `);
    assert.equal(status, 0, output);
    assert.match(output, /broken last world/);
    assert.match(output, /world=old\b/);
  });
});
