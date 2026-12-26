import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PermissionFlagsBits } from "discord.js";
import { Database } from "../../utils/database/Database";
import { describeWeek } from "../../utils/summary/describeWeek";
import off from "./off";
import on from "./on";

const monday = new Date(2026, 11, 28);
const at = (day: number, hour = 0) => new Date(2026, 11, day, hour);

describe("summary", () => {
  let folder: string;

  const turnOn = (missing?: bigint) =>
    on.run({
      source: "discord",
      guildId: "g1",
      options: {},
      interaction: {
        channelId: "c1",
        channel: { isThread: () => false },
        appPermissions: { has: (flags: bigint[]) => !flags.includes(missing ?? 0n) },
      },
    } as never);
  const turnOff = () => off.run({ source: "discord", guildId: "g1", options: {} } as never);

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "summary-"));
    Database.use(folder);
    Database.add("g1");
  });
  afterEach(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("is turned on and off, for Manage Server", async () => {
    assert.equal(on.permission, "ManageGuild");
    assert.equal(off.permission, "ManageGuild");
    assert.match(String(await turnOn()), /^This channel now gets/);
    assert.equal(Database.weeklySummaries.list()[0].channelId, "c1");
    assert.match(String(await turnOff()), /no longer/);
    assert.match(String(await turnOff()), /No channel/);
  });

  it("refuses a channel the bot cannot post in", async () => {
    for (const flag of ["ViewChannel", "SendMessages", "EmbedLinks"] as const) {
      assert.match(String(await turnOn(PermissionFlagsBits[flag])), /needs to see/);
    }
    assert.deepEqual(Database.weeklySummaries.list(), []);
  });

  it("tells only what happened from Monday to Sunday", () => {
    const sessions = Database.playSessions;
    const play = (player: string, from: Date, to: Date) =>
      sessions.extend(sessions.begin({ guildId: "g1", folder: "w" }, player, from.getTime()), to.getTime());
    // Only the hours inside the week count
    play("Big_Steve", at(20, 22), at(21, 2));
    play("Alex", at(27, 21), at(28, 5));
    play("Late", at(28, 1), at(28, 2));
    const world = { guildId: "g1", folder: "w" };
    for (const time of [at(20, 23), at(21), at(27, 23), at(28)]) {
      Database.playerDeaths.add(world, "Alex", time.getTime());
    }
    for (const time of [at(20, 23), at(21), at(27, 23), at(28)]) {
      Database.songPlays.add("g1", { url: "u", title: "My *song*" }, time.getTime());
    }
    const { words } = Database.get("g1")!;
    words.add("bad");
    words.count(["bad"], "1", at(20, 23));
    words.count(["bad", "bad"], "2", at(21));
    words.count(["bad"], "3", at(27, 23));
    words.count(["bad"], "4", at(28));

    assert.deepEqual(describeWeek("g1", monday), {
      description: "From 2026-12-21 to 2026-12-27",
      fields: [
        { name: "Played Minecraft the most", value: "1. Alex: 3h 00m\n2. Big\\_Steve: 2h 00m" },
        { name: "Died the most", value: "1. Alex: 2" },
        { name: "Played songs", value: "1. My \\*song\\*: 2" },
        { name: "Said the most tracked words", value: "1. <@2>: 2\n2. <@3>: 1" },
      ],
    });
    Database.minecraftLinks.approve("g1", { userId: "7", player: "big_steve" });
    assert.match(describeWeek("g1", monday)!.fields![0].value, /2\. Big\\_Steve \(<@7>\): 2h 00m$/);
    assert.match(describeWeek("g1", monday, false)!.fields![0].value, /Big_Steve: 2h/);
  });

  it("has nothing to tell of an empty week, and leaves out an empty part", () => {
    assert.equal(describeWeek("g1", monday), undefined);
    const { words } = Database.get("g1")!;
    words.add("bad");
    words.count(["bad"], "2", at(22));
    assert.equal(describeWeek("g1", monday)!.fields!.length, 1);
  });
});
