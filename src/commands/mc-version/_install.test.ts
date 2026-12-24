import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Command, Reply } from "../../utils/command/Command";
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
  const stubs: [object, string, PropertyDescriptor | undefined][] = [];
  const stub = (target: object, key: string, value: unknown) => {
    stubs.push([target, key, Object.getOwnPropertyDescriptor(target, key)]);
    Object.defineProperty(target, key, { value, configurable: true, writable: true });
  };

  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "mc-version-"));
    Database.use(folder);
  });
  afterEach(() => {
    // The last stub first, so a key stubbed twice gets its own value back
    for (const [target, key, own] of stubs.splice(0).reverse()) {
      if (own) Object.defineProperty(target, key, own);
      else delete (target as Record<string, unknown>)[key];
    }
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
    stub(server.jar, "customJar", undefined);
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
    stub(server.jar, "customJar", "/own/paper.jar");
    assert.match(await installVersion(world, "1.31", true), /\/own\/paper.jar, which the bot does not change/);
  });

  it("refuses a world whose file is broken", async () => {
    const { installVersion, server, worlds } = require("./_group");
    stub(server.jar, "customJar", undefined);
    stub(server.jar, "isOlder", async () => false);
    stub(server.jar, "ensure", () => assert.fail("nothing is downloaded"));
    stub(worlds, "fileError", () => "bot-world.json is not valid JSON");
    assert.match(await installVersion(world, "1.31", false), /file of Nowhere is broken.*not valid JSON.*fix it/);
  });

  it("says a world is already on the version, even while it runs, without a download", async () => {
    const { installVersion, server } = require("./_group");
    stub(server.jar, "customJar", undefined);
    stub(server.jar, "ensure", () => assert.fail("nothing is downloaded"));
    const reply = await installVersion({ ...world, running: true }, "1.30", false);
    assert.equal(reply, "Nowhere is already on Minecraft 1.30");
  });

  it("puts the world on the version once it is downloaded or found in the store", async () => {
    const { installVersion, server, worlds } = require("./_group");
    const written: [string, string][] = [];
    stub(server.jar, "customJar", undefined);
    stub(server.jar, "isOlder", async () => false);
    stub(worlds, "fileError", () => undefined);
    stub(worlds, "setVersion", (id: string, version: string) => written.push([id, version]));

    stub(server.jar, "ensure", async (id: string) => ({ version: id, from: "download" }));
    assert.match(await installVersion(world, "1.31", false), /^Downloaded Minecraft 1.31, Nowhere runs it/);
    stub(server.jar, "ensure", async (id: string) => ({ version: id, from: "store" }));
    assert.match(await installVersion(world, "1.32", false), /Nowhere runs Minecraft 1.32.*already downloaded/);
    assert.deepEqual(written, [[world.id, "1.31"], [world.id, "1.32"]]);
  });

  it("shows the version of the named world", async () => {
    const { server, worlds } = require("./_group");
    stub(server.jar, "customJar", undefined);
    stub(server.jar, "latest", async () => ({ release: "1.30", snapshot: "1.30" }));
    stub(worlds, "find", (named: string) => (named === "nowhere" ? world : "No world"));
    const reply = (await load("current").run({ source: "cli", options: { world: "nowhere" } } as never)) as Reply;
    assert.equal(reply.description, "The version of Nowhere");
    const values = reply.fields?.slice(0, 2).map((field) => field.value);
    assert.deepEqual(values, ["1.30", "1.30, up to date"]);
  });
});
