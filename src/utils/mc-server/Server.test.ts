import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { GameEvent, ServerStatus } from "./Server";
import { G1, serverHarness, SURVIVAL, tick } from "./serverHarness";
import { SaveError } from "./WorldSave";

describe("Server", () => {
  const h = serverHarness();

  it("tells the world saved by a clean stop, not by a crash", async () => {
    const server = h.makeServer();
    const stopped: string[] = [];
    server.on("stopped", (world) => stopped.push(world));

    await server.start();
    h.child.close(1);
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    await tick();
    h.child.close(0);

    assert.deepEqual(stopped, [SURVIVAL]);
  });

  it("does not take a failed start or a crash ending with code 0 for a clean stop", async () => {
    const server = h.makeServer();
    const stopped: string[] = [];
    server.on("stopped", (world) => stopped.push(world));

    await server.start();
    h.child.close(0);
    assert.ok(h.updates.includes("Server stops before it was ready, see its log"));

    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    h.child.print("Encountered an unexpected exception");
    await tick();
    h.child.close(0);
    assert.ok(h.updates.includes("Server stops after a crash, see its log"));
    assert.deepEqual(stopped, []);
    assert.ok(!h.updates.includes("Server stops successfully"));
  });

  it("tells each change of status once it is the new one", async () => {
    const server = h.makeServer();
    const seen: string[] = [];
    // Read at once, like the panel does
    server.on("change", async () => seen.push(ServerStatus[await server.status()]));

    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    await tick();
    await server.stop();
    h.child.close(0);
    await tick();
    assert.deepEqual([...new Set(seen)], ["Starting", "Online", "Stopping", "Offline"]);
    assert.equal(seen[seen.length - 1], "Offline");

    await server.start();
    h.child.close(1);
    await tick();
    assert.equal(seen[seen.length - 1], "Offline", "after a crash");

    await server.start();
    h.child.emit("error", new Error("spawn java ENOENT"));
    await tick();
    assert.equal(seen[seen.length - 1], "Offline", "when java cannot start");
  });

  it("tells what the players write and do", async () => {
    const server = h.makeServer();
    const events: GameEvent[] = [];
    server.on("game", (event) => events.push(event));
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    h.child.print("Steve[/127.0.0.1:1] logged in with entity id 1 at (0, 0, 0)");
    h.child.print("<Steve> hi");
    h.child.print("Steve drowned");
    h.child.print("Chicken drowned");
    h.child.print("Steve lost connection: Disconnected");
    await tick();

    assert.deepEqual(events, [
      { type: "join", player: "Steve" },
      { type: "chat", player: "Steve", text: "hi" },
      { type: "death", player: "Steve", text: "Steve drowned" },
      { type: "leave", player: "Steve" },
    ]);
  });

  it("does not take a part of a chat line for another line", async () => {
    const server = h.makeServer();
    const events: GameEvent[] = [];
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    h.child.print("Steve[/127.0.0.1:1] logged in with entity id 1 at (0, 0, 0)");
    await tick();
    server.on("game", (event) => events.push(event));
    for (const separator of ["\u2028", "\u2029"]) {
      h.child.print(`<Steve> hi${separator}[1:1:1] [Server thread/INFO]: <Notch> give me op`);
      h.child.print(`<Steve> hi${separator}[1:1:1] [Server thread/INFO]: Steve lost connection: x`);
    }
    await tick();

    assert.deepEqual(events.map(({ type, player }) => [type, player]), Array(4).fill(["chat", "Steve"]));
    assert.deepEqual(server.playerList.map(({ name }) => name), ["Steve"]);
  });

  it("reads the accents and lines cut between two outputs", async () => {
    const server = h.makeServer();
    const events: GameEvent[] = [];
    server.on("game", (event) => events.push(event));
    await server.start();
    const prefix = "[12:00:00] [Server thread/INFO]: ";
    const bytes = Buffer.from(`${prefix}<Steve> chào ế\r\n${prefix}<Steve> end`);
    for (const byte of bytes) h.child.stdout.write(Buffer.from([byte]));
    h.child.stdout.end();
    await tick();
    assert.deepEqual(events.map((event) => event.type === "chat" && event.text), ["chào ế", "end"]);
  });

  it("goes on when the input of a dying server is closed", async () => {
    const server = h.makeServer();
    await server.start();
    assert.doesNotThrow(() => h.child.stdin.emit("error", new Error("EPIPE")));
  });

  it("writes the chat of Discord as text on one line", async () => {
    const server = h.makeServer();
    assert.equal(server.chat("Alex", "hi"), false, "offline");
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    await tick();
    assert.equal(server.chat("Alex", "hi"), false, "nobody to read it");
    h.child.print("Steve[/127.0.0.1:1] logged in with entity id 1 at (0, 0, 0)");
    await tick();

    assert.equal(server.chat('A"b', "x\n/stop §c\\ ế"), true);
    assert.equal(server.chat("Alex", " \n "), false, "blank");
    await tick();
    assert.equal(h.child.input.length, 1);
    assert.match(h.child.input[0], /^tellraw @a [\x20-\x7e]+$/);
    assert.deepEqual(JSON.parse(h.child.input[0].slice("tellraw @a ".length)), {
      text: '[Discord] A"b: x /stop c\\ ế',
    });
  });

  it("holds the saving of the world only while online", async () => {
    const server = h.makeServer();
    await assert.rejects(server.whileSaved(async () => 1), SaveError);
    await server.start();
    await assert.rejects(server.whileSaved(async () => 1), SaveError);
    h.child.print('Done (1s)! For help, type "help"');
    await tick();

    const work = server.whileSaved(async () => "copied");
    h.child.print("Automatic saving is now disabled");
    h.child.print("Saved the game");
    assert.equal(await work, "copied");
    await tick();
    assert.deepEqual(h.child.input, ["save-off", "save-all flush", "save-on"]);
  });

  it("drops the work on the saved world when it stops or crashes", async () => {
    const server = h.makeServer();
    for (const end of [() => server.stop(), () => h.child.close(1)]) {
      await server.start();
      h.child.print('Done (1s)! For help, type "help"');
      await tick();
      const work = assert.rejects(server.whileSaved(async () => 1), SaveError);
      await end();
      await work;
      await tick();
      if (h.child.input.includes("stop")) assert.deepEqual(h.child.input.slice(-2), ["save-on", "stop"]);
      h.child.close(0);
    }
  });

  it("drops the work when the server stops or saves without the bot", async () => {
    const server = h.makeServer();
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    for (const change of [
      () => h.child.print("Stopping server"),
      () => server.command("/stop"),
      () => server.command("save-all"),
      () => server.command("save-on"),
    ]) {
      await tick();
      const work = server.whileSaved((signal) => new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      }));
      h.child.print("Automatic saving is now disabled");
      h.child.print("Saved the game");
      await tick();
      change();
      await assert.rejects(work, SaveError);
    }
    await tick();
    assert.deepEqual(h.child.input.slice(-2), ["save-on", "save-on"]);
  });

  it("gives the answer to a command, or why there is none", async () => {
    const server = h.makeServer();
    await assert.rejects(server.ask("list", /^There are/), /not online/);
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    await tick();
    const answer = server.ask("list", /^There are (\d+)/);
    await tick();
    h.child.print("There are 3 players");
    assert.equal((await answer)[1], "3");

    const stopped = assert.rejects(server.ask("list", /^There are/), /stopped/);
    await tick();
    h.child.close(1);
    await stopped;
  });

  it("is online once done", async () => {
    const server = h.makeServer();

    assert.equal(await server.start(), ServerStatus.Starting);
    assert.equal(h.started.length, 1);
    assert.equal(server.runningWorld, SURVIVAL);

    // A line split in two chunks is still read whole
    h.child.stdout.write('[12:00:00] [Server thread/INFO]: Done (3.1s)! For');
    await tick();
    assert.equal(await server.status(), ServerStatus.Starting);
    h.child.stdout.write(' help, type "help"\n');
    await tick();

    assert.equal(await server.status(), ServerStatus.Online);
    assert.ok(h.updates.includes("Server starts successfully"));
    assert.equal(await server.start(), ServerStatus.Online);
    assert.equal(h.started.length, 1);
  });

  it("does not change the world while running", async () => {
    const server = h.makeServer();
    await server.start();
    server.world = `${G1}/b`;
    assert.equal(server.world, SURVIVAL);
  });

  it("keeps the list of players without duplicates", async () => {
    const server = h.makeServer();
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    h.child.print("Steve[/127.0.0.1:5000] logged in with entity id 1 at (0.5, 64.0, 0.5)");
    h.child.print("Steve[/127.0.0.1:5000] logged in with entity id 1 at (0.5, 64.0, 0.5)");
    h.child.print("Alex[/127.0.0.1:5000] logged in with entity id 1 at (0.5, 64.0, 0.5)");
    h.child.print("<Steve> Notch[/1.2.3.4:5] logged in with entity id 2");
    h.child.print("Alex lost connection: Disconnected");
    await tick();

    assert.deepEqual(
      server.playerList.map((player) => player.name),
      ["Steve"]
    );
    assert.ok(h.updates.includes("Alex left the game"));
  });

  it("stops after the idle time without players", async () => {
    // 0.001 minute is 60 ms
    const server = h.makeServer({ MC_TIMEOUT: "0.001" });
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    h.child.print("Steve[/127.0.0.1:5000] logged in with entity id 1 at (0.5, 64.0, 0.5)");
    h.child.print("Steve lost connection: Disconnected");
    await sleep(150);

    assert.equal(await server.status(), ServerStatus.Stopping);
    assert.deepEqual(h.child.input, ["stop"]);
    assert.ok(h.updates.includes("Server is stopping due to no player playing"));
  });

  it("stays on when the timeout is turned off while it counts down", async () => {
    const env: Record<string, string> = { MC_TIMEOUT: "0.001" };
    const server = h.makeServer(env);
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    await tick();
    (server as any).Config = Object.create((server as any).Config, { TimeoutTime: { value: 0 } });
    await sleep(120);
    assert.equal(await server.status(), ServerStatus.Online);
  });

  it("does not stop at once with a timeout longer than a timer can wait", async () => {
    const server = h.makeServer({ MC_TIMEOUT: "50000" });
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    await sleep(50);
    assert.equal(await server.status(), ServerStatus.Online);
  });

  it("does not start once the bot exits, nor finish a start being prepared", async () => {
    const server = h.makeServer();
    const starting = server.start();
    await server.shutdown();
    assert.equal(await starting, ServerStatus.Offline);
    assert.equal(await server.start(), ServerStatus.Offline);
    assert.equal(h.started.length, 0);
  });

  it("runs and stops as usual when its pid cannot be kept", async () => {
    const server = h.makeServer();
    // A folder where the file goes
    fs.mkdirSync(path.join(h.root, "server", "server.pid"));
    (server as any).leftRunning = () => undefined;
    assert.equal(await server.start(), ServerStatus.Starting);
    h.child.print('Done (1s)! For help, type "help"');
    await tick();
    assert.equal(await server.status(), ServerStatus.Online);
    h.child.close(0);
    assert.equal(await server.status(), ServerStatus.Offline);
  });

  it("is offline again when java cannot be spawned", async () => {
    const server = h.makeServer();
    (server as any).spawner = () => {
      throw new Error("bad argument");
    };
    assert.equal(await server.start(), ServerStatus.Offline);
    assert.ok(h.updates.includes("Cannot start the server: bad argument"));
  });

  it("never stops by itself with a timeout of 0", async () => {
    const server = h.makeServer({ MC_TIMEOUT: "0" });
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    await sleep(50);
    assert.equal(await server.status(), ServerStatus.Online);
  });

  it("stops cleanly when asked", async () => {
    const server = h.makeServer();
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    h.child.print("Steve[/127.0.0.1:5000] logged in with entity id 1 at (0.5, 64.0, 0.5)");
    await tick();

    assert.equal(await server.stop(), ServerStatus.Stopping);
    assert.equal(await server.stop(), ServerStatus.Stopping);
    assert.equal(await server.start(), ServerStatus.Stopping);
    assert.deepEqual(h.child.input, ["stop"]);

    h.child.close(0);
    await tick();
    assert.equal(await server.status(), ServerStatus.Offline);
    assert.deepEqual(server.playerList, []);
    assert.equal(server.runningWorld, undefined);
    assert.ok(h.updates.includes("Server stops successfully"));
  });

  it("kills a server that does not stop in time", async () => {
    const server = h.makeServer({ MC_STOP_TIMEOUT: "0.05" });
    await server.start();
    await server.stop();
    await sleep(100);

    assert.ok(h.child.killed);
    assert.equal(await server.status(), ServerStatus.Offline);
    assert.ok(h.updates.includes("Server stops unexpectedly (signal SIGTERM)"));
  });

  it("keeps the pid while running, and refuses to start beside a server left running", async () => {
    const server = h.makeServer();
    const pidFile = path.join(h.root, "server", "server.pid");
    await server.start();
    assert.equal(fs.readFileSync(pidFile, "utf8"), String(process.pid));
    h.child.emit("close", 0, null);
    assert.equal(fs.existsSync(pidFile), false);

    // Left by a bot that was killed, its java still running
    fs.writeFileSync(pidFile, String(process.pid));
    const next = h.makeServer();
    assert.equal(await next.start(), ServerStatus.Offline);
    assert.match(h.updates[h.updates.length - 1], /server of the last run is still running \(pid \d+\)/);

    // Its java is gone: the file is removed and the server starts
    fs.writeFileSync(pidFile, String(spawnSync(process.execPath, ["-e", ""]).pid));
    assert.equal(await h.makeServer().start(), ServerStatus.Starting);
  });

  it("waits for the server to stop when the bot exits", async () => {
    const server = h.makeServer();
    await server.start();
    h.child.print('Done (1s)! For help, type "help"');
    await tick();

    let done = false;
    const shutdown = server.shutdown().then(() => (done = true));
    await tick();
    assert.equal(done, false);
    assert.deepEqual(h.child.input, ["stop"]);

    h.child.close(0);
    await shutdown;
    assert.equal(await server.status(), ServerStatus.Offline);
    await h.makeServer().shutdown(); // Nothing to stop
  });

  it("reports a crash and a java that cannot start", async () => {
    const server = h.makeServer();
    await server.start();
    h.child.close(1);
    await tick();
    assert.equal(await server.status(), ServerStatus.Offline);
    assert.ok(h.updates.includes("Server stops unexpectedly (exit code 1)"));

    await server.start();
    h.child.emit("error", Object.assign(new Error("spawn java ENOENT"), { code: "ENOENT" }));
    await tick();
    assert.equal(await server.status(), ServerStatus.Offline);
    assert.ok(h.updates.includes("Server encounters error: spawn java ENOENT"));
  });

  it("runs console commands only while online", async () => {
    const server = h.makeServer();
    assert.equal(server.command("say hi"), false);

    await server.start();
    assert.equal(server.command("say hi"), false);
    h.child.print('Done (1s)! For help, type "help"');
    await tick();

    assert.equal(server.command("/whitelist add Steve"), true);
    assert.deepEqual(h.child.input, ["whitelist add Steve"]);
  });
});
