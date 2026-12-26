import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildRows } from "../../utils/command/Components";
import { Database } from "../../utils/database/Database";
import type { ReplyMessage } from "../../utils/web/types";
import history from "./history";
import top from "./top";

const G1 = "111111111111111111";
const G2 = "222222222222222222";
const DAY = 24 * 3600_000;

describe("music history and top", () => {
  let folder: string;
  const run = async (command: typeof history | typeof top, options = {}, guildId = G1, source = "discord") =>
    (await command.run({ source, guildId, options } as never)) as ReplyMessage | string;
  const play = (title: string, by?: string, time = Date.now(), url = `https://youtu.be/${title}`) =>
    Database.songPlays.add(G1, { url, title, by }, time);

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "history-"));
    Database.use(folder);
    Database.add(G1);
    Database.add(G2);
  });
  afterEach(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("lists the last songs first, in pages", async () => {
    for (let i = 1; i <= 12; i++) play(`S${i}`, i === 12 ? "42" : undefined);
    const first = (await run(history)) as ReplyMessage;
    assert.equal(first.description, "Songs played, page 1 of 2:");
    assert.equal(first.fields!.length, 10);
    assert.equal(first.fields![0].name, "S12");
    assert.match(first.fields![0].value, /^https:\/\/youtu\.be\/S12\n<t:\d+:R> · <@42>$/);
    assert.doesNotMatch(first.fields![1].value, /@/);
    const last = (await run(history, { page: 99 })) as ReplyMessage;
    assert.deepEqual(last.fields!.map(({ name }) => name), ["S2", "S1"]);
  });

  it("offers each song once to add again, without the links too long for a menu", async () => {
    play("A");
    play("B");
    play("A");
    play("File", undefined, Date.now(), `https://cdn.discordapp.com/${"x".repeat(100)}.mp3`);
    const reply = (await run(history)) as ReplyMessage;
    assert.equal(reply.fields!.length, 4);
    assert.deepEqual(reply.select!.choices.map(({ name }) => name), ["A", "B"]);
    assert.equal(reply.select!.command, "music add");
    assert.doesNotThrow(() => buildRows(reply).map((row) => row.toJSON()));
  });

  it("ranks the songs and who asked, of a period", async () => {
    play("Old", "1", Date.now() - 60 * DAY);
    play("Old", "1", Date.now() - 60 * DAY);
    play("Old", "1", Date.now() - 60 * DAY);
    play("New", "2");
    play("Renamed", "2", Date.now(), "https://youtu.be/New");
    const all = (await run(top)) as ReplyMessage;
    assert.deepEqual(all.fields, [
      { name: "1. Old", value: "https://youtu.be/Old\nPlayed 3 times" },
      { name: "2. Renamed", value: "https://youtu.be/New\nPlayed 2 times" },
      { name: "Asked for the most songs", value: "1. <@1>: 3\n2. <@2>: 2" },
    ]);
    const week = (await run(top, { period: "Week" })) as ReplyMessage;
    assert.deepEqual(week.fields!.map(({ name }) => name), ["1. Renamed", "Asked for the most songs"]);
    assert.match(String(await run(top, { period: "year" })), /must be all, week or month/);
  });

  it("shows nothing of another server", async () => {
    play("A", "1");
    assert.match(String(await run(history, {}, G2)), /No song has been played/);
    assert.match(String(await run(top, {}, G2)), /No song played/);
  });
});
