import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
import { Config } from "../Config";
import { Updater } from "../Updater";
import { GameEvent, Server, ServerStatus, Spawner } from "./Server";
import { ServerConfig } from "./ServerConfig";
import { SaveError } from "./WorldSave";

/**
 * A fake java process: lines are written to its output by the test.
 */
class FakeProcess extends EventEmitter {
  stdout = new PassThrough();
  stderr = new PassThrough();
  stdin = new PassThrough();
  input: string[] = [];
  killed = false;
  // A process that runs, for the pid file
  pid = process.pid;

  constructor() {
    super();
    this.stdin.on("data", (data) => this.input.push(...String(data).split("\n").filter(Boolean)));
  }

  print(message: string) {
    this.stdout.write(`[12:00:00] [Server thread/INFO]: ${message}\n`);
  }

  close(code: number | null, signal: string | null = null) {
    this.emit("close", code, signal);
  }

  kill() {
    this.killed = true;
    setImmediate(() => this.close(null, "SIGTERM"));
    return true;
  }
}

const G1 = "111111111111111111";
const SURVIVAL = `${G1}/survival`;

describe("Server", () => {
  let root: string;
  let versions: Map<string, { version?: string; error?: string }>;
  let written: [string, string][];
  let remembered: string[];
  let started: { command: string; args: string[]; cwd: string }[];
  let child: FakeProcess;
  let updates: string[];
  let servers: Server[];

  const spawner: Spawner = (command, args, options) => {
    started.push({ command, args, cwd: options.cwd });
    child = new FakeProcess();
    return child as never;
  };

  function makeServer(env: Record<string, string> = {}) {
    const config = new ServerConfig(new Config({
      MC_DIR: path.join(root, "server"),
      MC_WORLD_DIR: path.join(root, "worlds"),
      ...env,
    }));
    fs.mkdirSync(config.Directory, { recursive: true });
    // A version already stored, so nothing is downloaded
    const folder = path.join(config.Directory, "versions", "1.30");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "server.jar"), "jar");
    const sha1 = crypto.createHash("sha1").update("jar").digest("hex");
    fs.writeFileSync(path.join(folder, "version.json"), JSON.stringify({ version: "1.30", sha1 }));

    const server = new Server(config, spawner);
    servers.push(server);
    server.world = SURVIVAL;
    server.worldVersion = {
      get: (id) => versions.get(id) ?? {},
      set: (id, version) => void written.push([id, version]),
    };
    server.remember = (id) => remembered.push(id);
    server.updater = {
      send: async (reply: { description: string }) => {
        updates.push(reply.description);
      },
    } as unknown as Updater;
    return server;
  }

  function storeVersion(version: string) {
    const folder = path.join(root, "server", "versions", version);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "server.jar"), "jar");
    const sha1 = crypto.createHash("sha1").update("jar").digest("hex");
    fs.writeFileSync(path.join(folder, "version.json"), JSON.stringify({ version, sha1 }));
  }

  // Let the streams and events run
  const tick = () => sleep(10);

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "server-"));
    started = [];
    updates = [];
    servers = [];
    versions = new Map([[SURVIVAL, { version: "1.30" }]]);
    written = [];
    remembered = [];
  });

  afterEach(async () => {
    // Close the fake processes left running, and their timers with them
    for (const server of servers) {
      const process = (server as any).process as FakeProcess | undefined;
      process?.close(0);
    }
    await tick();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("tells the world saved by a clean stop, not by a crash", async () => {
    const server = makeServer();
    const stopped: string[] = [];
    server.on("stopped", (world) => stopped.push(world));

    await server.start();
    child.close(1);
    await server.start();
    child.close(0);

    assert.deepEqual(stopped, [SURVIVAL]);
  });

  it("tells each change of status once it is the new one", async () => {
    const server = makeServer();
    const seen: string[] = [];
    // Read at once, like the panel does
    server.on("change", async () => seen.push(ServerStatus[await server.status()]));

    await server.start();
    child.print('Done (1s)! For help, type "help"');
    await tick();
    await server.stop();
    child.close(0);
    await tick();
    assert.deepEqual([...new Set(seen)], ["Starting", "Online", "Stopping", "Offline"]);
    assert.equal(seen[seen.length - 1], "Offline");

    await server.start();
    child.close(1);
    await tick();
    assert.equal(seen[seen.length - 1], "Offline", "after a crash");

    await server.start();
    child.emit("error", new Error("spawn java ENOENT"));
    await tick();
    assert.equal(seen[seen.length - 1], "Offline", "when java cannot start");
  });

  it("tells what the players write and do", async () => {
    const server = makeServer();
    const events: GameEvent[] = [];
    server.on("game", (event) => events.push(event));
    await server.start();
    child.print('Done (1s)! For help, type "help"');
    child.print("Steve[/127.0.0.1:1] logged in with entity id 1 at (0, 0, 0)");
    child.print("<Steve> hi");
    child.print("Steve drowned");
    child.print("Chicken drowned");
    child.print("Steve lost connection: Disconnected");
    await tick();

    assert.deepEqual(events, [
      { type: "join", player: "Steve" },
      { type: "chat", player: "Steve", text: "hi" },
      { type: "death", player: "Steve", text: "Steve drowned" },
      { type: "leave", player: "Steve" },
    ]);
  });

  it("does not take a part of a chat line for another line", async () => {
    const server = makeServer();
    const events: GameEvent[] = [];
    await server.start();
    child.print('Done (1s)! For help, type "help"');
    child.print("Steve[/127.0.0.1:1] logged in with entity id 1 at (0, 0, 0)");
    await tick();
    server.on("game", (event) => events.push(event));
    for (const separator of ["\u2028", "\u2029"]) {
      child.print(`<Steve> hi${separator}[1:1:1] [Server thread/INFO]: <Notch> give me op`);
      child.print(`<Steve> hi${separator}[1:1:1] [Server thread/INFO]: Steve lost connection: x`);
    }
    await tick();

    assert.deepEqual(events.map(({ type, player }) => [type, player]), Array(4).fill(["chat", "Steve"]));
    assert.deepEqual(server.playerList.map(({ name }) => name), ["Steve"]);
  });

  it("reads the accents and lines cut between two outputs", async () => {
    const server = makeServer();
    const events: GameEvent[] = [];
    server.on("game", (event) => events.push(event));
    await server.start();
    const prefix = "[12:00:00] [Server thread/INFO]: ";
    const bytes = Buffer.from(`${prefix}<Steve> chào ế\r\n${prefix}<Steve> end`);
    for (const byte of bytes) child.stdout.write(Buffer.from([byte]));
    child.stdout.end();
    await tick();
    assert.deepEqual(events.map((event) => event.type === "chat" && event.text), ["chào ế", "end"]);
  });

  it("goes on when the input of a dying server is closed", async () => {
    const server = makeServer();
    await server.start();
    assert.doesNotThrow(() => child.stdin.emit("error", new Error("EPIPE")));
  });

  it("writes the chat of Discord as text on one line", async () => {
    const server = makeServer();
    assert.equal(server.chat("Alex", "hi"), false, "offline");
    await server.start();
    child.print('Done (1s)! For help, type "help"');
    await tick();
    assert.equal(server.chat("Alex", "hi"), false, "nobody to read it");
    child.print("Steve[/127.0.0.1:1] logged in with entity id 1 at (0, 0, 0)");
    await tick();

    assert.equal(server.chat('A"b', "x\n/stop §c\\ ế"), true);
    assert.equal(server.chat("Alex", " \n "), false, "blank");
    await tick();
    assert.equal(child.input.length, 1);
    assert.match(child.input[0], /^tellraw @a [\x20-\x7e]+$/);
    assert.deepEqual(JSON.parse(child.input[0].slice("tellraw @a ".length)), {
      text: '[Discord] A"b: x /stop c\\ ế',
    });
  });

  it("holds the saving of the world only while online", async () => {
    const server = makeServer();
    await assert.rejects(server.whileSaved(async () => 1), SaveError);
    await server.start();
    await assert.rejects(server.whileSaved(async () => 1), SaveError);
    child.print('Done (1s)! For help, type "help"');
    await tick();

    const work = server.whileSaved(async () => "copied");
    child.print("Automatic saving is now disabled");
    child.print("Saved the game");
    assert.equal(await work, "copied");
    await tick();
    assert.deepEqual(child.input, ["save-off", "save-all flush", "save-on"]);
  });

  it("drops the work on the saved world when it stops or crashes", async () => {
    const server = makeServer();
    for (const end of [() => server.stop(), () => child.close(1)]) {
      await server.start();
      child.print('Done (1s)! For help, type "help"');
      await tick();
      const work = assert.rejects(server.whileSaved(async () => 1), SaveError);
      await end();
      await work;
      await tick();
      if (child.input.includes("stop")) assert.deepEqual(child.input.slice(-2), ["save-on", "stop"]);
      child.close(0);
    }
  });

  it("drops the work when the server stops or saves without the bot", async () => {
    const server = makeServer();
    await server.start();
    child.print('Done (1s)! For help, type "help"');
    for (const change of [
      () => child.print("Stopping server"),
      () => server.command("/stop"),
      () => server.command("save-all"),
      () => server.command("save-on"),
    ]) {
      await tick();
      const work = server.whileSaved((signal) => new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      }));
      child.print("Automatic saving is now disabled");
      child.print("Saved the game");
      await tick();
      change();
      await assert.rejects(work, SaveError);
    }
    await tick();
    assert.deepEqual(child.input.slice(-2), ["save-on", "save-on"]);
  });

  it("gives the answer to a command, or why there is none", async () => {
    const server = makeServer();
    await assert.rejects(server.ask("list", /^There are/), /not online/);
    await server.start();
    child.print('Done (1s)! For help, type "help"');
    await tick();
    const answer = server.ask("list", /^There are (\d+)/);
    await tick();
    child.print("There are 3 players");
    assert.equal((await answer)[1], "3");

    const stopped = assert.rejects(server.ask("list", /^There are/), /stopped/);
    await tick();
    child.close(1);
    await stopped;
  });

  it("does not start a world that is blocked", async () => {
    const server = makeServer();
    server.blocked = (world) => `${world} is being copied`;

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.equal(started.length, 0);
    assert.ok(updates.includes(`Cannot start the server: ${SURVIVAL} is being copied`));
  });

  it("starts in the folder of the guild with the jar of the version of the world", async () => {
    const server = makeServer();
    versions.set(SURVIVAL, { version: "1.21.4" });
    storeVersion("1.21.4");

    assert.equal(await server.start(), ServerStatus.Starting);
    const [spawned] = started;
    assert.equal(spawned.command, "java");
    assert.equal(spawned.cwd, path.join(root, "worlds", G1));
    assert.deepEqual(spawned.args.slice(-4), ["--universe", path.join(root, "worlds", G1), "--world", "survival"]);
    assert.ok(spawned.args.includes(`-DbundlerRepoDir=${path.join(root, "server")}`));
    assert.equal(spawned.args[spawned.args.indexOf("-jar") + 1], server.jar.fileOf("1.21.4"));
    assert.deepEqual(written, [], "the version was already in the file");
    assert.deepEqual(remembered, [SURVIVAL]);
  });

  it("writes the newest release in a world without a version, once downloaded", async () => {
    const server = makeServer();
    versions.set(SURVIVAL, {});
    server.jar.newestRelease = async () => "1.30";

    assert.equal(await server.start(), ServerStatus.Starting);
    assert.deepEqual(written, [[SURVIVAL, "1.30"]]);
    assert.equal(started[0].args[started[0].args.indexOf("-jar") + 1], server.jar.fileOf("1.30"));
  });

  it("does not write a version when none can be found", async () => {
    const server = makeServer();
    versions.set(SURVIVAL, {});
    // Mojang cannot be reached, and the stored 1.30 has no release time to be taken as the newest
    server.jar.latest = async () => {
      throw new Error("fetch failed");
    };

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.match(updates[updates.length - 1], /no version is downloaded/);
    assert.deepEqual(written, []);
    assert.equal(started.length, 0);
  });

  it("refuses a world not in a guild", async () => {
    const server = makeServer();
    server.world = "old";

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.match(updates[updates.length - 1], /world move/);
    assert.equal(started.length, 0);
  });

  it("refuses a world whose file is broken, without writing it", async () => {
    const server = makeServer();
    versions.set(SURVIVAL, { error: "bot-world.json is not valid JSON" });

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.match(updates[updates.length - 1], /bot-world\.json is not valid JSON/);
    assert.deepEqual(written, []);
    assert.equal(started.length, 0);
  });

  it("refuses a world without a version while the jar of the owner is left", async () => {
    const server = makeServer();
    versions.set(SURVIVAL, {});
    fs.writeFileSync(path.join(root, "server", "server.jar"), "own jar");

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.match(updates[updates.length - 1], /no longer runs a server\.jar it did not download/);
    assert.deepEqual(written, []);
  });

  it("runs the jar of the owner without reading or writing a version", async () => {
    const own = path.join(root, "server", "paper.jar");
    const server = makeServer({ MC_DIR: own });
    fs.writeFileSync(own, "jar");
    server.worldVersion = {
      get: () => assert.fail("no version is read"),
      set: () => assert.fail("no version is written"),
    };

    assert.equal(await server.start(), ServerStatus.Starting);
    assert.equal(started[0].args[started[0].args.indexOf("-jar") + 1], own);
  });

  it("writes eula.txt in the guild folder", async () => {
    const server = makeServer();
    await server.start();
    assert.equal(fs.readFileSync(path.join(root, "worlds", G1, "eula.txt"), "utf8"), "eula=true\n");
  });

  it("is online once done", async () => {
    const server = makeServer();

    assert.equal(await server.start(), ServerStatus.Starting);
    assert.equal(started.length, 1);
    assert.equal(server.runningWorld, SURVIVAL);

    // A line split in two chunks is still read whole
    child.stdout.write('[12:00:00] [Server thread/INFO]: Done (3.1s)! For');
    await tick();
    assert.equal(await server.status(), ServerStatus.Starting);
    child.stdout.write(' help, type "help"\n');
    await tick();

    assert.equal(await server.status(), ServerStatus.Online);
    assert.ok(updates.includes("Server starts successfully"));
    assert.equal(await server.start(), ServerStatus.Online);
    assert.equal(started.length, 1);
  });

  it("does not change the world while running", async () => {
    const server = makeServer();
    await server.start();
    server.world = `${G1}/b`;
    assert.equal(server.world, SURVIVAL);
  });

  it("keeps the list of players without duplicates", async () => {
    const server = makeServer();
    await server.start();
    child.print('Done (1s)! For help, type "help"');
    child.print("Steve[/127.0.0.1:5000] logged in with entity id 1 at (0.5, 64.0, 0.5)");
    child.print("Steve[/127.0.0.1:5000] logged in with entity id 1 at (0.5, 64.0, 0.5)");
    child.print("Alex[/127.0.0.1:5000] logged in with entity id 1 at (0.5, 64.0, 0.5)");
    child.print("<Steve> Notch[/1.2.3.4:5] logged in with entity id 2");
    child.print("Alex lost connection: Disconnected");
    await tick();

    assert.deepEqual(
      server.playerList.map((player) => player.name),
      ["Steve"]
    );
    assert.ok(updates.includes("Alex left the game"));
  });

  it("stops after the idle time without players", async () => {
    // 0.001 minute is 60 ms
    const server = makeServer({ MC_TIMEOUT: "0.001" });
    await server.start();
    child.print('Done (1s)! For help, type "help"');
    child.print("Steve[/127.0.0.1:5000] logged in with entity id 1 at (0.5, 64.0, 0.5)");
    child.print("Steve lost connection: Disconnected");
    await sleep(150);

    assert.equal(await server.status(), ServerStatus.Stopping);
    assert.deepEqual(child.input, ["stop"]);
    assert.ok(updates.includes("Server is stopping due to no player playing"));
  });

  it("never stops by itself with a timeout of 0", async () => {
    const server = makeServer({ MC_TIMEOUT: "0" });
    await server.start();
    child.print('Done (1s)! For help, type "help"');
    await sleep(50);
    assert.equal(await server.status(), ServerStatus.Online);
  });

  it("stops cleanly when asked", async () => {
    const server = makeServer();
    await server.start();
    child.print('Done (1s)! For help, type "help"');
    child.print("Steve[/127.0.0.1:5000] logged in with entity id 1 at (0.5, 64.0, 0.5)");
    await tick();

    assert.equal(await server.stop(), ServerStatus.Stopping);
    assert.equal(await server.stop(), ServerStatus.Stopping);
    assert.equal(await server.start(), ServerStatus.Stopping);
    assert.deepEqual(child.input, ["stop"]);

    child.close(0);
    await tick();
    assert.equal(await server.status(), ServerStatus.Offline);
    assert.deepEqual(server.playerList, []);
    assert.equal(server.runningWorld, undefined);
    assert.ok(updates.includes("Server stops successfully"));
  });

  it("kills a server that does not stop in time", async () => {
    const server = makeServer({ MC_STOP_TIMEOUT: "0.05" });
    await server.start();
    await server.stop();
    await sleep(100);

    assert.ok(child.killed);
    assert.equal(await server.status(), ServerStatus.Offline);
    assert.ok(updates.includes("Server stops unexpectedly (signal SIGTERM)"));
  });

  it("keeps the pid while running, and refuses to start beside a server left running", async () => {
    const server = makeServer();
    const pidFile = path.join(root, "server", "server.pid");
    await server.start();
    assert.equal(fs.readFileSync(pidFile, "utf8"), String(process.pid));
    child.emit("close", 0, null);
    assert.equal(fs.existsSync(pidFile), false);

    // Left by a bot that was killed, its java still running
    fs.writeFileSync(pidFile, String(process.pid));
    const next = makeServer();
    assert.equal(await next.start(), ServerStatus.Offline);
    assert.match(updates[updates.length - 1], /server of the last run is still running \(pid \d+\)/);

    // Its java is gone: the file is removed and the server starts
    fs.writeFileSync(pidFile, String(spawnSync(process.execPath, ["-e", ""]).pid));
    assert.equal(await makeServer().start(), ServerStatus.Starting);
  });

  it("waits for the server to stop when the bot exits", async () => {
    const server = makeServer();
    await server.start();
    child.print('Done (1s)! For help, type "help"');
    await tick();

    let done = false;
    const shutdown = server.shutdown().then(() => (done = true));
    await tick();
    assert.equal(done, false);
    assert.deepEqual(child.input, ["stop"]);

    child.close(0);
    await shutdown;
    assert.equal(await server.status(), ServerStatus.Offline);
    await makeServer().shutdown(); // Nothing to stop
  });

  it("reports a crash and a java that cannot start", async () => {
    const server = makeServer();
    await server.start();
    child.close(1);
    await tick();
    assert.equal(await server.status(), ServerStatus.Offline);
    assert.ok(updates.includes("Server stops unexpectedly (exit code 1)"));

    await server.start();
    child.emit("error", Object.assign(new Error("spawn java ENOENT"), { code: "ENOENT" }));
    await tick();
    assert.equal(await server.status(), ServerStatus.Offline);
    assert.ok(updates.includes("Server encounters error: spawn java ENOENT"));
  });

  it("runs console commands only while online", async () => {
    const server = makeServer();
    assert.equal(server.command("say hi"), false);

    await server.start();
    assert.equal(server.command("say hi"), false);
    child.print('Done (1s)! For help, type "help"');
    await tick();

    assert.equal(server.command("/whitelist add Steve"), true);
    assert.deepEqual(child.input, ["whitelist add Steve"]);
  });

  it("does not start when the java cannot run the installed version", async () => {
    const server = makeServer({ MC_JAVA: "no-such-java-program" });
    // A version installed by the bot, which needs Java 25
    const folder = path.join(root, "server", "versions", "1.30");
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
    assert.equal(started.length, 0);
    assert.ok(
      updates.includes(
        'Cannot start the server: cannot run "no-such-java-program", is Java installed?'
      )
    );
  });

  it("does not start when the jar cannot be prepared", async () => {
    const own = path.join(root, "server", "paper.jar");
    const server = makeServer({ MC_DIR: own });

    assert.equal(await server.start(), ServerStatus.Offline);
    assert.equal(started.length, 0);
    assert.ok(
      updates.includes(`Cannot start the server: The jar ${own} set in MC_DIR does not exist`)
    );
  });
});
