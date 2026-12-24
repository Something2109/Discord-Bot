import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Command } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import type { World } from "../../utils/mc-server/world/WorldService";

describe("mc-version install", () => {
  let folder: string;
  const load = (name: string) => require(`./${name}`).default as Command;
  // Never a world on the disk: nothing may be written in the worlds of the bot
  const world: World = {
    id: "111111111111111111/nowhere",
    guild: "111111111111111111",
    folder: "nowhere",
    name: "Nowhere",
    description: "",
    version: "1.30",
    status: "ready",
    running: false,
  };
  const stubs: [object, string][] = [];
  const stub = (target: object, key: string, value: unknown) => {
    Object.defineProperty(target, key, { value, configurable: true });
    stubs.push([target, key]);
  };

  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "mc-version-"));
    Database.use(folder);
  });
  afterEach(() => {
    for (const [target, key] of stubs.splice(0)) delete (target as Record<string, unknown>)[key];
  });
  after(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("takes a world and no longer checks the guild of the running world", () => {
    for (const name of ["install", "update", "current"]) {
      const command = load(name);
      assert.equal(command.before, undefined, name);
      assert.ok(command.options?.some((option) => option.name === "world" && !option.required), name);
    }
  });

  it("refuses an older version from Discord, and while the world runs or a download runs", async () => {
    const { installVersion, server } = require("./_group");
    stub(server.jar, "isCustom", false);
    stub(server.jar, "isOlder", async () => true);
    const ensure = () => assert.fail("nothing is downloaded");
    stub(server.jar, "ensure", ensure);

    assert.match(await installVersion(world, "1.29", false), /older than 1.30.*only allowed from the bot console/);
    stub(server.jar, "isOlder", async () => false);
    assert.match(await installVersion({ ...world, running: true }, "1.31", true), /Stop the server/);
    stub(server.jar, "busy", "1.31");
    assert.match(await installVersion(world, "1.31", true), /1.31 is being downloaded/);
  });

  it("refuses with the jar of the owner", async () => {
    const { installVersion, server } = require("./_group");
    stub(server.jar, "isCustom", true);
    assert.match(await installVersion(world, "1.31", true), /does not change/);
  });
});
