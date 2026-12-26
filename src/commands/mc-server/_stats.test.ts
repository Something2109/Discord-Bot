import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AnyCommand } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import type { ReplyMessage } from "../../utils/web/types";

const G1 = "111111111111111111";
const G2 = "222222222222222222";
const HOUR = 3600_000;

describe("mc-server stats", () => {
  let folder: string;
  let stats: AnyCommand;

  // Loading a command opens the database, which must not be the real one
  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "stats-"));
    Database.use(folder);
    stats = require("./stats").default;

    const world = { guildId: G1, folder: "survival" };
    const now = Date.now();
    const play = (player: string, start: number, end: number) =>
      Database.playSessions.extend(Database.playSessions.begin(world, player, start), end);
    // Months ago, then just now
    play("Old_Steve_", now - 5000 * HOUR, now - 4990 * HOUR);
    play("Alex", now - 5000 * HOUR, now - 4999.5 * HOUR);
    Database.playerDeaths.add(world, "Alex", now - 5000 * HOUR);
    Database.playerDeaths.add(world, "Alex", now);
    Database.playerDeaths.add(world, "Old_Steve_", now - 5000 * HOUR);
  });
  after(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  const run = async (player?: string, source = "cli", guildId = G1) =>
    (await stats.run({ source, guildId, options: { player } } as never)) as ReplyMessage | string;

  it("ranks the players of each period", async () => {
    const { fields } = (await run()) as ReplyMessage;
    assert.deepEqual(fields, [
      { name: "This week", value: "Nobody played" },
      { name: "This month", value: "Nobody played" },
      { name: "All time", value: "1. Old_Steve_: 10h 00m\n2. Alex: 30m" },
      { name: "Most deaths", value: "1. Alex: 2\n2. Old_Steve_: 1" },
    ]);
  });

  it("shows a player, whatever the case of the name", async () => {
    const { description, fields } = (await run("alex")) as ReplyMessage;
    assert.equal(description, "Alex");
    assert.deepEqual(fields!.slice(0, 3).map(({ value }) => value), ["0m", "0m", "30m (#2)"]);
    assert.equal(fields![3].name, "Last online");
    assert.deepEqual(fields![4], { name: "Deaths", value: "1 this week, 1 this month, 2 of all time" });
  });

  it("writes the names and the times as Discord shows them", async () => {
    const { description, fields } = (await run("old_steve_", "discord")) as ReplyMessage;
    assert.equal(description, "Old\\_Steve\\_");
    assert.match(fields![3].value, /^<t:\d+:R>$/);
  });

  it("says when there is nothing, and shows nothing of another guild", async () => {
    assert.match(String(await run("Nobody")), /No player named Nobody/);
    assert.match(String(await run(undefined, "discord", G2)), /Nobody has played/);
    assert.match(String(await run("Alex", "discord", G2)), /No player named Alex/);
    const { autocomplete } = stats.options![0];
    const suggest = (guildId: string) => autocomplete!({ source: "discord", guildId, typed: "al", given: {} });
    assert.deepEqual(await suggest(G1), [{ name: "Alex", value: "Alex" }]);
    assert.deepEqual(await suggest(G2), []);
  });
});
