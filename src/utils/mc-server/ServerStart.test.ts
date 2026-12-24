import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ServerStatus } from "./Server";
import { G1, serverHarness, SURVIVAL } from "./serverHarness";

describe("Server start", () => {
  const h = serverHarness();

  it("does not start a world that is blocked", async () => {
    const server = h.makeServer();
    server.blocked = (world) => `${world} is being copied`;

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.equal(h.started.length, 0);
    assert.ok(h.updates.includes(`Cannot start the server: ${SURVIVAL} is being copied`));
  });

  it("starts in the folder of the guild with the jar of the version of the world", async () => {
    const server = h.makeServer();
    h.versions.set(SURVIVAL, { version: "1.21.4" });
    h.storeVersion("1.21.4");

    assert.equal(await server.start(), ServerStatus.Starting);
    const [spawned] = h.started;
    assert.equal(spawned.command, "java");
    assert.equal(spawned.cwd, path.join(h.root, "worlds", G1));
    assert.deepEqual(spawned.args.slice(-4), ["--universe", path.join(h.root, "worlds", G1), "--world", "survival"]);
    assert.ok(spawned.args.includes(`-DbundlerRepoDir=${path.join(h.root, "server")}`));
    assert.equal(spawned.args[spawned.args.indexOf("-jar") + 1], server.jar.fileOf("1.21.4"));
    assert.deepEqual(h.written, [], "the version was already in the file");
    assert.deepEqual(h.remembered, [SURVIVAL]);
  });

  it("runs java itself, not the launcher in front of it, so its pid is the one of the server", async () => {
    const server = h.makeServer();
    h.realJava = path.join(h.root, "jdk", "bin", "java.exe");

    assert.equal(await server.start(), ServerStatus.Starting);
    assert.equal(h.started[0].command, h.realJava);
  });

  it("writes the newest release in a world without a version, once downloaded", async () => {
    const server = h.makeServer();
    h.versions.set(SURVIVAL, {});
    server.jar.newestRelease = async () => "1.30";

    assert.equal(await server.start(), ServerStatus.Starting);
    assert.deepEqual(h.written, [[SURVIVAL, "1.30"]]);
    assert.equal(h.started[0].args[h.started[0].args.indexOf("-jar") + 1], server.jar.fileOf("1.30"));
  });

  it("does not write a version when none can be found", async () => {
    const server = h.makeServer();
    h.versions.set(SURVIVAL, {});
    // Mojang cannot be reached, and the stored 1.30 has no release time to be taken as the newest
    server.jar.latest = async () => {
      throw new Error("fetch failed");
    };

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.match(h.updates[h.updates.length - 1], /no version is downloaded/);
    assert.deepEqual(h.written, []);
    assert.equal(h.started.length, 0);
  });

  it("refuses a world not in a guild", async () => {
    const server = h.makeServer();
    server.world = "old";

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.match(h.updates[h.updates.length - 1], /world move/);
    assert.equal(h.started.length, 0);
  });

  it("refuses a world whose file is broken, without writing it", async () => {
    const server = h.makeServer();
    h.versions.set(SURVIVAL, { error: "bot-world.json is not valid JSON" });

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.match(h.updates[h.updates.length - 1], /bot-world\.json is not valid JSON/);
    assert.deepEqual(h.written, []);
    assert.equal(h.started.length, 0);
  });

  it("refuses a world without a version while the jar of the owner is left", async () => {
    const server = h.makeServer();
    h.versions.set(SURVIVAL, {});
    fs.writeFileSync(path.join(h.root, "server", "server.jar"), "own jar");

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.match(h.updates[h.updates.length - 1], /no longer runs a server\.jar it did not download/);
    assert.deepEqual(h.written, []);
  });

  it("runs the jar of the owner without reading or writing a version", async () => {
    const own = path.join(h.root, "server", "paper.jar");
    const server = h.makeServer({ MC_DIR: own });
    fs.writeFileSync(own, "jar");
    server.worldVersion = {
      get: () => assert.fail("no version is read"),
      set: () => assert.fail("no version is h.written"),
    };

    assert.equal(await server.start(), ServerStatus.Starting);
    assert.equal(h.started[0].args[h.started[0].args.indexOf("-jar") + 1], own);
  });

  it("writes eula.txt in the guild folder", async () => {
    const server = h.makeServer();
    await server.start();
    assert.equal(fs.readFileSync(path.join(h.root, "worlds", G1, "eula.txt"), "utf8"), "eula=true\n");
  });

  it("does not start when the java cannot run the installed version", async () => {
    const server = h.makeServer({ MC_JAVA: "no-such-java-program" });
    // A version installed by the bot, which needs Java 25
    const folder = path.join(h.root, "server", "versions", "1.30");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "server.jar"), "jar");
    fs.writeFileSync(
      path.join(folder, "version.json"),
      JSON.stringify({
        version: "1.30",
        sha1: crypto.createHash("sha1").update("jar").digest("hex"),
        java: 25,
      })
    );

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.equal(h.started.length, 0);
    assert.ok(
      h.updates.includes(
        'Cannot start the server: cannot run "no-such-java-program", is Java installed?'
      )
    );
  });

  it("does not start when the jar cannot be prepared", async () => {
    const own = path.join(h.root, "server", "paper.jar");
    const server = h.makeServer({ MC_DIR: own });

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.equal(h.started.length, 0);
    assert.ok(
      h.updates.includes(`Cannot start the server: The jar ${own} set in MC_DIR does not exist`)
    );
  });
});
