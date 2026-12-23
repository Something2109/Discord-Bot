import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { ServerBackups } from "./ServerBackups";

describe("ServerBackups", () => {
  let server: EventEmitter & { online: boolean; playerList: unknown[]; world: string };
  let settings: Record<string, string>;
  let made: unknown[][];
  let told: string[];
  let answer: () => string | undefined;
  let backups: ServerBackups;

  const later = (minutes: number) => Date.now() + minutes * 60000;

  beforeEach(() => {
    server = Object.assign(new EventEmitter(), { online: true, playerList: [], world: "survival" });
    settings = { "mc.backups": "5", "mc.backup_interval": "30" };
    made = [];
    told = [];
    answer = () => undefined;
    const make = (kind: string) => async (...args: unknown[]) => {
      made.push([kind, ...args]);
      return answer();
    };
    backups = new ServerBackups(
      server as any,
      { backup: make("running"), backupStopped: make("stopped") } as any,
      { get: (name: string) => settings[name] } as any,
      (description) => told.push(description)
    );
  });

  it("backs up the world once the server stopped, and tells it", async () => {
    server.emit("stopped", "survival");
    await backups.settled();
    assert.deepEqual(made, [["stopped", "survival", 5]]);
    assert.deepEqual(told, ["Backed up the world survival"]);
  });

  it("tells a backup that failed", async () => {
    answer = () => {
      throw new Error("disk full");
    };
    server.emit("stopped", "survival");
    await backups.settled();
    assert.deepEqual(told, ["Cannot back up the world survival, see the log of the bot"]);
  });

  it("backs up the running world only after someone played", async () => {
    await backups.tick(later(31));
    assert.deepEqual(made, []);

    server.emit("game", { type: "join", player: "Steve" });
    await backups.tick(later(62));
    assert.deepEqual(made, [["running", "survival", 3, true]]);
    assert.deepEqual(told, [], "quiet when it works");
  });

  it("makes none by itself when no backup is kept", async () => {
    settings["mc.backups"] = "0";
    server.emit("stopped", "survival");
    server.emit("game", { type: "join", player: "Steve" });
    await backups.settled();
    await backups.tick(later(31));
    assert.deepEqual(made, []);
  });
});
