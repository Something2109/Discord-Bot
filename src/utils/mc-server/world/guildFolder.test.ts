import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { prepareGuildFolder } from "./guildFolder";

const G1 = "111111111111111111";

describe("Guild folder", () => {
  let dir: string;
  let root: string;
  let serverDir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "guild-folder-"));
    root = path.join(dir, "worlds");
    serverDir = path.join(dir, "server");
    fs.mkdirSync(path.join(serverDir, "plugins"), { recursive: true });
    fs.writeFileSync(path.join(serverDir, "server.properties"), "motd=shared\n");
    fs.writeFileSync(path.join(serverDir, "whitelist.json"), "[]");
    fs.writeFileSync(path.join(serverDir, "ops.json"), "[]");
    fs.writeFileSync(path.join(serverDir, "plugins", "a.jar"), "jar");
  });

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("copies the server files once, and the lists only when asked", () => {
    prepareGuildFolder(root, G1, { serverDir, customJar: false, copyLists: false });
    assert.ok(fs.existsSync(path.join(root, G1, "server.properties")));
    assert.ok(!fs.existsSync(path.join(root, G1, "whitelist.json")));
    assert.ok(!fs.existsSync(path.join(root, G1, "plugins")));
    fs.writeFileSync(path.join(root, G1, "server.properties"), "motd=mine\n");
    prepareGuildFolder(root, G1, { serverDir, customJar: true, copyLists: true });
    assert.equal(fs.readFileSync(path.join(root, G1, "server.properties"), "utf8"), "motd=mine\n");
    assert.ok(fs.existsSync(path.join(root, G1, "whitelist.json")));
    assert.ok(fs.existsSync(path.join(root, G1, "plugins", "a.jar")));
  });

  it("skips the files missing in the server folder", () => {
    prepareGuildFolder(root, G1, { serverDir, customJar: true, copyLists: true });
    assert.ok(!fs.existsSync(path.join(root, G1, "banned-ips.json")));
    assert.ok(!fs.existsSync(path.join(root, G1, "mods")));
  });

  it("keeps a list already in the guild folder", () => {
    fs.mkdirSync(path.join(root, G1), { recursive: true });
    fs.writeFileSync(path.join(root, G1, "whitelist.json"), "[\"mine\"]");
    prepareGuildFolder(root, G1, { serverDir, customJar: false, copyLists: true });
    assert.equal(fs.readFileSync(path.join(root, G1, "whitelist.json"), "utf8"), "[\"mine\"]");
  });

  it("refuses a guild id that is not one", () => {
    assert.throws(() => prepareGuildFolder(root, "../x", { serverDir, customJar: false, copyLists: false }));
    assert.throws(() => prepareGuildFolder(root, "", { serverDir, customJar: false, copyLists: false }));
    assert.ok(!fs.existsSync(path.join(dir, "x")));
  });
});
