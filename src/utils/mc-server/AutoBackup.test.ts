import assert from "node:assert/strict";
import { AutoBackup } from "./AutoBackup";

describe("AutoBackup", () => {
  let now: number;
  let online: boolean;
  let players: number;
  let interval: number;
  let runs: number;
  let works: boolean;
  let auto: AutoBackup;

  beforeEach(() => {
    now = 0;
    online = true;
    players = 0;
    interval = 30;
    runs = 0;
    works = true;
    auto = new AutoBackup({
      online: () => online,
      players: () => players,
      interval: () => interval,
      run: async () => {
        runs++;
        return works;
      },
    }, now);
    auto.tick(now);
  });

  const pass = async (minutes: number) => {
    for (let i = 0; i < minutes; i++) await auto.tick((now += 60000));
  };

  it("runs after the interval, when someone played", async () => {
    await pass(60);
    assert.equal(runs, 0, "nobody");
    auto.played();
    await pass(1);
    assert.equal(runs, 1);
    await pass(60);
    assert.equal(runs, 1, "nobody since");
  });

  it("runs again while someone stays", async () => {
    players = 1;
    auto.played();
    await pass(29);
    assert.equal(runs, 0);
    await pass(1);
    assert.equal(runs, 1);
    await pass(30);
    assert.equal(runs, 2);
  });

  it("follows the setting, 0 turning it off", async () => {
    players = 1;
    auto.played();
    interval = 0;
    await pass(100);
    assert.equal(runs, 0);
    interval = 5;
    await pass(1);
    assert.equal(runs, 1);
  });

  it("starts anew with each session", async () => {
    auto.played();
    await pass(29);
    online = false;
    await pass(1);
    online = true;
    await pass(29);
    assert.equal(runs, 0);
    auto.played();
    await pass(1);
    assert.equal(runs, 1);
  });

  it("tries again after a failure, even once everyone left", async () => {
    works = false;
    auto.played();
    await pass(30);
    works = true;
    await pass(29);
    assert.equal(runs, 1);
    await pass(1);
    assert.equal(runs, 2);
    await pass(60);
    assert.equal(runs, 2);
  });
});
