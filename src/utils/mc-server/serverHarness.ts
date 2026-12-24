import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
import { Config } from "../Config";
import { Updater } from "../Updater";
import { Server, Spawner } from "./Server";
import { ServerConfig } from "./ServerConfig";

/**
 * A fake java process: lines are written to its output by the test.
 */
export class FakeProcess extends EventEmitter {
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

export const G1 = "111111111111111111";
export const SURVIVAL = `${G1}/survival`;

// Let the streams and events run
export const tick = () => sleep(10);

/** Writes a jar of a version in the store of the bot, so nothing is downloaded. */
function storeVersionIn(directory: string, version: string) {
  const folder = path.join(directory, "versions", version);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "server.jar"), "jar");
  const sha1 = crypto.createHash("sha1").update("jar").digest("hex");
  fs.writeFileSync(path.join(folder, "version.json"), JSON.stringify({ version, sha1 }));
}

/**
 * Servers in a new folder for each test, with a fake java, and what they did.
 * Registers the hooks of the describe it is called in.
 */
export function serverHarness() {
  const h = {
    root: "",
    versions: new Map<string, { version?: string; error?: string }>(),
    written: [] as [string, string][],
    remembered: [] as string[],
    started: [] as { command: string; args: string[]; cwd: string }[],
    child: undefined as unknown as FakeProcess,
    updates: [] as string[],
    servers: [] as Server[],
    /** What the launcher of java leads to, java itself by default. */
    realJava: undefined as string | undefined,

    makeServer(env: Record<string, string> = {}) {
      const config = new ServerConfig(new Config({
        MC_DIR: path.join(h.root, "server"),
        MC_WORLD_DIR: path.join(h.root, "worlds"),
        ...env,
      }));
      fs.mkdirSync(config.Directory, { recursive: true });
      storeVersionIn(config.Directory, "1.30");

      const server = new Server(config, spawner, async (java) => h.realJava ?? java);
      h.servers.push(server);
      server.world = SURVIVAL;
      server.worldVersion = {
        get: (id) => h.versions.get(id) ?? {},
        set: (id, version) => void h.written.push([id, version]),
      };
      server.remember = (id) => h.remembered.push(id);
      server.updater = {
        send: async (reply: { description: string }) => {
          h.updates.push(reply.description);
        },
      } as unknown as Updater;
      return server;
    },

    storeVersion(version: string) {
      storeVersionIn(path.join(h.root, "server"), version);
    },
  };

  const spawner: Spawner = (command, args, options) => {
    h.started.push({ command, args, cwd: options.cwd });
    h.child = new FakeProcess();
    return h.child as never;
  };

  beforeEach(() => {
    h.root = fs.mkdtempSync(path.join(os.tmpdir(), "server-"));
    h.started = [];
    h.updates = [];
    h.servers = [];
    h.versions = new Map([[SURVIVAL, { version: "1.30" }]]);
    h.written = [];
    h.remembered = [];
    h.realJava = undefined;
  });

  afterEach(async () => {
    // Close the fake processes left running, and their timers with them
    for (const server of h.servers) {
      const running = (server as unknown as { process?: FakeProcess }).process;
      running?.close(0);
    }
    await tick();
    fs.rmSync(h.root, { recursive: true, force: true });
  });

  return h;
}
