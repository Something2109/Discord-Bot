import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readWorldFile, writeWorldFile } from "./WorldFile";
import { WorldService } from "./WorldService";

const G1 = "111111111111111111";
const G2 = "222222222222222222";

describe("WorldService", () => {
  // The worlds are one level down, so a test can put a world just outside them
  let base: string;
  let root: string;
  let running: string | undefined;
  let prepared: string[];
  let worlds: WorldService;

  function makeWorld(id: string) {
    fs.mkdirSync(path.join(root, id), { recursive: true });
    fs.writeFileSync(path.join(root, id, "level.dat"), "");
  }

  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), "worlds-"));
    root = path.join(base, "worlds");
    fs.mkdirSync(root);
    running = undefined;
    prepared = [];
    worlds = new WorldService(root, () => running, undefined, undefined, (guildId) => prepared.push(guildId));
  });

  afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

  it("finds the worlds in the guild folders and the old ones at the root", () => {
    makeWorld(`${G1}/survival`);
    makeWorld(`${G2}/survival`);
    makeWorld("old");
    assert.deepEqual(
      worlds.list().map((w) => [w.id, w.guild]).sort(),
      [[`${G1}/survival`, G1], [`${G2}/survival`, G2], ["old", ""]]
    );
  });

  it("takes a root folder with level.dat as a world even if its name is digits", () => {
    makeWorld("333333333333333333");
    assert.equal(worlds.get("333333333333333333")?.guild, "");
  });

  it("skips hidden folders and the other files of a guild folder", () => {
    makeWorld(`${G1}/a`);
    makeWorld(`${G1}/.trash/old`);
    makeWorld(".trash/x");
    fs.writeFileSync(path.join(root, G1, "whitelist.json"), "[]");
    fs.mkdirSync(path.join(root, G1, "logs"));
    fs.writeFileSync(path.join(root, G1, "logs", "latest.log"), "x");
    assert.deepEqual(worlds.list().map((w) => w.id), [`${G1}/a`]);
  });

  it("lists the worlds with their status", () => {
    makeWorld("survival");
    fs.mkdirSync(path.join(root, "fresh"));
    fs.mkdirSync(path.join(root, "junk"));
    fs.writeFileSync(path.join(root, "junk", "notes.txt"), "not a world");

    const list = worlds.list();
    assert.deepEqual(list.map((w) => [w.id, w.status]), [["fresh", "new"], ["survival", "ready"]]);
    assert.ok(list.find((w) => w.id === "survival")?.modified);
  });

  it("shows a guild only its worlds and a direct message none", () => {
    makeWorld(`${G1}/a`);
    makeWorld(`${G2}/b`);
    makeWorld("old");
    assert.deepEqual(worlds.list(G1).map((w) => w.folder), ["a"]);
    assert.deepEqual(worlds.list(""), []);
    assert.equal(worlds.canUse("", "old"), false);
    assert.equal(worlds.canUse(undefined, "old"), false);
    assert.equal(worlds.canUse(G1, `${G1}/a`), true);
    assert.equal(worlds.canUse(G2, `${G1}/a`), false);
  });

  it("reads the name, description and version from the world file", () => {
    makeWorld(`${G1}/a`);
    assert.equal(worlds.get(`${G1}/a`)?.name, "a");
    writeWorldFile(path.join(root, G1, "a"), { name: "Alpha", description: "First", version: "1.21.4" });

    const world = worlds.get(`${G1}/a`);
    assert.deepEqual([world?.name, world?.description, world?.version], ["Alpha", "First", "1.21.4"]);
    assert.equal(worlds.fileError(`${G1}/a`), undefined);

    fs.writeFileSync(path.join(root, G1, "a", "bot-world.json"), "{");
    assert.match(worlds.fileError(`${G1}/a`)!, /not valid JSON/);
    assert.equal(worlds.get(`${G1}/a`)?.name, "a");
  });

  it("creates a world in the folder of its guild, preparing the guild folder", () => {
    const world = worlds.create(G1, "main", "Main");
    assert.equal(typeof world, "object");
    assert.deepEqual(prepared, [G1]);
    assert.deepEqual(readWorldFile(path.join(root, G1, "main")).meta, { name: "Main" });
    assert.equal(worlds.get(`${G1}/main`)?.status, "new");
    assert.equal(worlds.get(`${G1}/main`)?.name, "Main");
  });

  it("refuses to create a world with a bad guild or folder, or a used one", () => {
    worlds.create(G1, "main");
    assert.match(String(worlds.create(G1, "main")), /already exists/);
    assert.match(String(worlds.create(G1, "../escape")), /can only have/);
    assert.match(String(worlds.create(G1, ".hidden")), /can only have/);
    assert.match(String(worlds.create("../x", "a")), /not a server/);
    assert.match(String(worlds.create("123", "a")), /not a server/);
    assert.match(String(worlds.create("", "333333333333333333")), /named like a server id/);
    assert.deepEqual(prepared, [G1]);
    assert.equal(worlds.create("", "loose") instanceof Object, true);
    assert.deepEqual(prepared, [G1]);
  });

  it("never reaches the disk with an id that leaves its folder", async () => {
    makeWorld("old");
    const outside = path.join(base, "x");
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, "level.dat"), "");
    for (const id of ["../x", `${G1}/../../x`, `${G1}/..`, "a/b", "12/x"]) {
      assert.equal(worlds.get(id), undefined, id);
      assert.match(String(worlds.trash(id)), /No world/, id);
      assert.match(String(await worlds.backup(id, 1)), /No world/, id);
      assert.match(String(await worlds.restore(id, "x")), /No world/, id);
      assert.match(String(worlds.move(id, G2)), /No world/, id);
      assert.deepEqual(worlds.backups(id), [], id);
      assert.equal(worlds.size(id), 0, id);
      assert.equal(worlds.fileError(id), undefined, id);
      assert.throws(() => worlds.rename(id, "n"), /No world/, id);
      assert.throws(() => worlds.describe(id, "d"), /No world/, id);
      assert.throws(() => worlds.setVersion(id, "1.21"), /No world/, id);
    }
    assert.deepEqual(fs.readdirSync(outside), ["level.dat"]);
    assert.deepEqual(fs.readdirSync(base).sort(), ["worlds", "x"]);
  });

  it("moves a world and its backups to another guild", async () => {
    makeWorld(`${G1}/a`);
    assert.equal(await worlds.backup(`${G1}/a`, 5), undefined);
    assert.equal(worlds.backups(`${G1}/a`).length, 1);

    const moved = worlds.move(`${G1}/a`, G2);
    assert.equal(typeof moved, "object");
    assert.equal((moved as { id: string }).id, `${G2}/a`);
    assert.deepEqual(prepared, [G2]);
    assert.equal(worlds.get(`${G1}/a`), undefined);
    assert.equal(worlds.backups(`${G2}/a`).length, 1);
    assert.equal(worlds.backups(`${G1}/a`).length, 0);
  });

  it("tells where the backups stayed when only the world could move", async () => {
    makeWorld(`${G1}/a`);
    await worlds.backup(`${G1}/a`, 5);
    // A file where the backups folder of the other guild goes
    fs.mkdirSync(path.join(root, G2));
    fs.writeFileSync(path.join(root, G2, ".backups"), "");

    assert.throws(
      () => worlds.move(`${G1}/a`, G2),
      (error: Error) =>
        error.message.includes(path.join(root, G2, "a")) && error.message.includes(path.join(root, G1, ".backups", "a"))
    );
    assert.ok(worlds.get(`${G2}/a`));
    assert.equal(worlds.backups(`${G1}/a`).length, 1);
  });

  it("refuses to give a world the backups another one left", async () => {
    makeWorld(`${G1}/a`);
    makeWorld(`${G2}/a`);
    await worlds.backup(`${G2}/a`, 5);
    // Deleted by hand, or by a version of the bot that left the backups
    fs.rmSync(path.join(root, G2, "a"), { recursive: true });

    assert.match(String(worlds.move(`${G1}/a`, G2)), /backups of another world/);
    assert.match(String(worlds.create(G2, "a")), /backups of another world/);
    assert.ok(worlds.get(`${G1}/a`));
    assert.equal(worlds.get(`${G2}/a`), undefined);
  });

  it("refuses to move a running world, or onto a folder the guild already has", () => {
    makeWorld(`${G1}/a`);
    makeWorld(`${G1}/b`);
    makeWorld(`${G2}/b`);
    running = `${G1}/a`;
    assert.match(String(worlds.move(`${G1}/a`, G2)), /Stop the server/);
    assert.match(String(worlds.move(`${G1}/b`, G2)), /already has/);
    assert.match(String(worlds.move(`${G1}/b`, G1)), /already in/);
    assert.match(String(worlds.move(`${G1}/b`, "nope")), /not a server/);
    assert.ok(worlds.get(`${G1}/a`) && worlds.get(`${G1}/b`));
  });

  it("refuses to move a world while a server the bot does not control runs", () => {
    makeWorld(`${G1}/a`);
    worlds = new WorldService(root, () => undefined, () => 42);
    assert.match(String(worlds.move(`${G1}/a`, G2)), /pid 42/);
  });

  it("tells how to get a world to start when there is none", () => {
    assert.match(String(worlds.choose("world")), /world new <guild> <folder>/);
    assert.match(String(worlds.choose("world", G1)), /no world for this server yet.*bot owner/);

    makeWorld(`${G2}/survival`);
    assert.match(String(worlds.choose("world", G1)), /bot owner/);
  });

  it("starts the last world of the guild, else its first one", () => {
    makeWorld(`${G1}/creative`);
    makeWorld(`${G1}/survival`);
    makeWorld(`${G2}/other`);

    const chosen = (last: string, guildId?: string) => (worlds.choose(last, guildId) as { id: string }).id;
    assert.equal(chosen(`${G1}/survival`, G1), `${G1}/survival`);
    assert.equal(chosen("gone", G1), `${G1}/creative`);
    assert.equal(chosen(`${G2}/other`, G1), `${G1}/creative`);
    assert.equal(chosen(`${G2}/other`), `${G2}/other`);
  });

  it("never chooses a world not in a guild", () => {
    makeWorld("old");
    assert.equal(typeof worlds.choose("old"), "string");
    assert.equal(typeof worlds.choose("old", G1), "string");
  });

  it("finds a world by id, folder, name or a unique part", () => {
    makeWorld(`${G1}/w1`);
    makeWorld(`${G1}/w2`);
    makeWorld(`${G2}/w1`);
    worlds.rename(`${G1}/w1`, "Survival Season 2");
    worlds.rename(`${G1}/w2`, "Creative");

    assert.equal((worlds.find(`${G2}/w1`) as any).id, `${G2}/w1`);
    assert.equal((worlds.find("w2") as any).id, `${G1}/w2`);
    assert.equal((worlds.find("creative") as any).id, `${G1}/w2`);
    assert.equal((worlds.find("season") as any).id, `${G1}/w1`);
    assert.equal((worlds.find("w1", G2) as any).id, `${G2}/w1`);
    assert.match(worlds.find("w1") as string, /More than one world/);
    assert.match(worlds.find("zzz") as string, /No world matches/);
    assert.match(worlds.find("creative", G2) as string, /No world matches/);
  });

  it("rename, describe and setVersion keep the other information in the file", () => {
    makeWorld(`${G1}/w1`);
    worlds.rename(`${G1}/w1`, "One");
    worlds.describe(`${G1}/w1`, "The first world");
    worlds.setVersion(`${G1}/w1`, "1.21.4");

    const world = worlds.get(`${G1}/w1`);
    assert.deepEqual([world?.name, world?.description, world?.version], ["One", "The first world", "1.21.4"]);
    assert.deepEqual(readWorldFile(path.join(root, G1, "w1")).meta, {
      name: "One",
      description: "The first world",
      version: "1.21.4",
    });
  });

  it("refuses to write the file of a world while it is broken", () => {
    makeWorld(`${G1}/w1`);
    const world = { id: `${G1}/w1`, name: "One" };
    assert.equal(worlds.cannotWrite(world), undefined);
    fs.writeFileSync(path.join(root, G1, "w1", "bot-world.json"), "{");
    assert.match(String(worlds.cannotWrite(world)), /file of One is broken \(bot-world.json is not valid JSON\)/);
  });

  it("suggests the matching worlds by id", () => {
    makeWorld(`${G1}/w1`);
    makeWorld(`${G1}/w2`);
    worlds.rename(`${G1}/w1`, "Survival");

    assert.deepEqual(worlds.suggest("surv", G1), [{ name: "Survival (w1)", value: `${G1}/w1` }]);
    assert.deepEqual(worlds.suggest("w2", G1), [{ name: "w2", value: `${G1}/w2` }]);
    assert.deepEqual(worlds.suggest("w2", G2), []);
  });

  it("tells the guild of each world when suggesting the worlds of every guild", () => {
    makeWorld(`${G1}/survival`);
    makeWorld(`${G2}/survival`);
    makeWorld("old");

    assert.deepEqual(worlds.suggest("").map((choice) => choice.name).sort(), [
      "old · not in a server",
      `survival · ${G1}`,
      `survival · ${G2}`,
    ]);
  });

  it("moves a world to the trash of its guild and refuses the running one", () => {
    makeWorld(`${G1}/w1`);

    running = `${G1}/w1`;
    assert.match(String(worlds.trash(`${G1}/w1`)), /Stop the server/);
    assert.equal(worlds.get(`${G1}/w1`)?.running, true);

    running = undefined;
    const result = worlds.trash(`${G1}/w1`) as { movedTo?: string };
    assert.ok(result.movedTo?.startsWith(path.join(root, G1, ".trash")) && fs.existsSync(result.movedTo));
    assert.equal(worlds.get(`${G1}/w1`), undefined);
    assert.deepEqual(worlds.list(), []);
    assert.match(String(worlds.trash(`${G1}/w1`)), /No world/);
  });

  it("moves the backups of a world to the trash with it", async () => {
    makeWorld(`${G1}/a`);
    await worlds.backup(`${G1}/a`, 5);
    const { movedTo } = worlds.trash(`${G1}/a`) as { movedTo: string };

    assert.equal(fs.readdirSync(`${movedTo}-backups`).length, 1);
    assert.ok(worlds.create(G1, "a") instanceof Object);
    assert.deepEqual(worlds.backups(`${G1}/a`), []);
  });

  it("refuses to trash a world while a server the bot does not control runs", () => {
    makeWorld(`${G1}/a`);
    worlds = new WorldService(root, undefined, () => 42);
    assert.match(String(worlds.trash(`${G1}/a`)), /pid 42/);
    assert.ok(worlds.get(`${G1}/a`));
  });

  it("refuses a name or a description its file cannot hold", () => {
    makeWorld(`${G1}/a`);
    assert.match(String(worlds.rename(`${G1}/a`, "n".repeat(101))), /at most 100/);
    assert.match(String(worlds.describe(`${G1}/a`, "d".repeat(1001))), /at most 1000/);
    assert.match(String(worlds.create(G1, "b", "n".repeat(101))), /at most 100/);
    assert.equal(worlds.get(`${G1}/b`), undefined);
    assert.equal(worlds.fileError(`${G1}/a`), undefined);

    assert.equal(worlds.rename(`${G1}/a`, "n".repeat(100)), undefined);
    assert.equal(worlds.describe(`${G1}/a`, "d".repeat(1000)), undefined);
    assert.equal(worlds.fileError(`${G1}/a`), undefined);
  });

  it("measures the size of a world", () => {
    makeWorld(`${G1}/w1`);
    fs.mkdirSync(path.join(root, G1, "w1", "region"));
    fs.writeFileSync(path.join(root, G1, "w1", "region", "r.0.0.mca"), "x".repeat(100));
    assert.equal(worlds.size(`${G1}/w1`), 100);
  });

  it("backs up and restores a world inside its guild folder", async () => {
    makeWorld(`${G1}/w1`);
    assert.equal(await worlds.backup(`${G1}/w1`, 5), undefined);
    assert.ok(fs.existsSync(path.join(root, G1, ".backups", "w1")));
    const [{ id }] = worlds.backups(`${G1}/w1`);
    const result = await worlds.restore(`${G1}/w1`, id);
    assert.ok(typeof result !== "string" && result.movedTo?.startsWith(path.join(root, G1, ".trash")));
    assert.ok(fs.existsSync(path.join(root, G1, "w1", "level.dat")));
  });

  it("does not take the folders the server makes in a guild folder for worlds", () => {
    makeWorld(`${G1}/a`);
    for (const name of ["mods", "Plugins", "config"]) fs.mkdirSync(path.join(root, G1, name));
    assert.deepEqual(worlds.list().map((w) => w.id), [`${G1}/a`]);
    assert.match(String(worlds.trash(`${G1}/mods`)), /No world/);
    assert.ok(fs.existsSync(path.join(root, G1, "mods")));
  });

  it("refuses to create or move a world named like a file of the server", () => {
    // Like a custom jar, whose folders are copied into the guild folder
    worlds = new WorldService(root, undefined, undefined, undefined, (guildId) => {
      fs.mkdirSync(path.join(root, guildId, "config"), { recursive: true });
      fs.writeFileSync(path.join(root, guildId, "server.properties"), "");
    });
    for (const folder of ["config", "server.properties", "MODS"]) {
      assert.match(String(worlds.create(G1, folder)), /used by the server/, folder);
    }
    assert.deepEqual(worlds.list(G1), []);
    makeWorld("plugins");
    assert.match(String(worlds.move("plugins", G1)), /used by the server/);
    assert.ok(fs.existsSync(path.join(root, "plugins", "level.dat")));
  });

  it("refuses a world folder ending with a dot or a space, which Windows would drop", () => {
    for (const folder of ["mods.", "config ", "survival.", "a. "]) {
      assert.match(String(worlds.create(G1, folder)), /cannot end with/, JSON.stringify(folder));
    }
    assert.deepEqual(worlds.list(G1), []);
    assert.ok(!fs.existsSync(path.join(root, G1, "mods")));
    assert.ok(typeof worlds.create(G1, "v1.2 test") !== "string", "a dot or a space inside the name is fine");
  });
});
