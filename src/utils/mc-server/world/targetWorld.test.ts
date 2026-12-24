import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { targetWorld } from "./targetWorld";
import { World, WorldService } from "./WorldService";

const G1 = "111111111111111111";
const G2 = "222222222222222222";

describe("targetWorld", () => {
  let root: string;
  let worlds: WorldService;
  let last: Record<string, string>;
  const lastWorlds = { get: (guildId: string) => last[guildId] };
  const discord = (guildId?: string) => ({ source: "discord" as const, guildId });
  const cli = { source: "cli" as const, guildId: undefined };

  function makeWorld(id: string) {
    fs.mkdirSync(path.join(root, id), { recursive: true });
    fs.writeFileSync(path.join(root, id, "level.dat"), "");
  }
  const idOf = (world: World | string) => (typeof world === "string" ? world : world.id);

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "target-world-"));
    worlds = new WorldService(root);
    last = {};
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it("finds the named world", () => {
    makeWorld(`${G1}/survival`);
    makeWorld(`${G1}/creative`);
    assert.equal(idOf(targetWorld(worlds, lastWorlds, discord(G1), "creative")), `${G1}/creative`);
  });

  it("takes the last world of the guild without a name", () => {
    makeWorld(`${G1}/survival`);
    makeWorld(`${G1}/creative`);
    last[G1] = `${G1}/creative`;
    last[""] = `${G1}/survival`;
    assert.equal(idOf(targetWorld(worlds, lastWorlds, discord(G1))), `${G1}/creative`);
    assert.equal(idOf(targetWorld(worlds, lastWorlds, cli)), `${G1}/survival`);
  });

  it("takes the only world without a last one", () => {
    makeWorld(`${G1}/survival`);
    assert.equal(idOf(targetWorld(worlds, lastWorlds, discord(G1))), `${G1}/survival`);
    assert.equal(idOf(targetWorld(worlds, lastWorlds, cli)), `${G1}/survival`);
  });

  it("asks for a name with two worlds and no last one", () => {
    makeWorld(`${G1}/survival`);
    makeWorld(`${G1}/creative`);
    assert.match(idOf(targetWorld(worlds, lastWorlds, discord(G1))), /Name the world/);
    // A last world that is gone is not taken
    last[G1] = `${G1}/gone`;
    assert.match(idOf(targetWorld(worlds, lastWorlds, discord(G1))), /Name the world/);
  });

  it("never gives a guild a world of another guild", () => {
    makeWorld(`${G2}/survival`);
    last[G1] = `${G2}/survival`;
    last[""] = `${G2}/survival`;
    assert.match(idOf(targetWorld(worlds, lastWorlds, discord(G1), "survival")), /No world matches/);
    assert.match(idOf(targetWorld(worlds, lastWorlds, discord(G1))), /no world/i);
    assert.match(idOf(targetWorld(worlds, lastWorlds, discord(undefined))), /no world/i);
  });
});
