import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AnyCommand } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { MusicManager } from "../../utils/music/MusicManager";
import type { ReplyMessage } from "../../utils/web/types";
import leave from "./leave";
import seek from "./seek";
import skip from "./skip";
import stop from "./stop";
import voteskip from "./voteskip";

describe("music votes", () => {
  let folder: string;
  let listeners: string[];
  const player = () => MusicManager.get("g1").player;
  const song = (title: string) => ({ url: `https://youtu.be/${title}`, title });

  const context = (user: string, options = {}, mover = false) => {
    const members = new Map(
      [...listeners, "bot"].map((id) => [id, { id, user: { id, bot: id === "bot" } }] as const)
    );
    const channel = { id: "voice", members };
    return {
      source: "discord",
      guildId: "g1",
      options,
      interaction: {
        user: { id: user },
        member: { permissions: { has: () => mover } },
        guild: { members: { me: { voice: { channel } } } },
      },
    } as never;
  };
  /** Only the command: its check joins the voice channel. */
  const press = async (user: string, options = {}, mover = false) =>
    ((await skip.run(context(user, options, mover))) as ReplyMessage).description;

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "votes-"));
    Database.use(folder);
    Database.add("g1");
    Database.voteSkip.turn("g1", true);
    listeners = ["1", "2", "3", "4"];
    (player() as any).library = { stream: () => new Promise(() => {}) };
    player().enqueue([song("A"), song("B"), song("C")], "1");
  });
  afterEach(() => {
    MusicManager.destroy("g1");
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("skips once more than half of the listeners agree, each counted once", async () => {
    assert.match(await press("2"), /^1 of 3 votes to skip A/);
    assert.match(await press("2"), /^1 of 3/);
    assert.match(await press("3"), /^2 of 3/);
    assert.equal(await press("4"), "Skipped A");
    assert.match(await press("4"), /^1 of 3 votes to skip B/, "the votes were for A");
  });

  it("does not count who left", async () => {
    await press("2");
    listeners = ["1", "3", "4"];
    assert.match(await press("3"), /^1 of 2/);
  });

  it("lets who added the song, a mover, a lone listener and the console skip alone", async () => {
    assert.equal(await press("1"), "Skipped A");
    assert.equal(await press("2", {}, true), "Skipped B");
    listeners = ["2"];
    assert.equal(await press("2"), "Skipped C");
    player().enqueue([song("D")]);
    const reply = await skip.run({ source: "cli", guildId: "g1", options: {} } as never);
    assert.equal((reply as ReplyMessage).description, "Skipped D");
  });

  it("cannot be avoided by skipping several songs, stopping, leaving or seeking", async () => {
    assert.match(await press("1", { number: 2 }), /only Move Members/);
    for (const command of [stop, leave, seek] as AnyCommand[]) {
      assert.match(String(await command.before!(context("2", { time: "1" }))), /only Move Members/, command.name);
    }
    assert.equal(player().current?.title, "A");
  });

  it("is off by default, and changed with Manage Server", async () => {
    assert.equal(voteskip.permission, "ManageGuild");
    const run = async (options: object) => String(await voteskip.run({ guildId: "g1", options } as never));
    assert.match(await run({ enabled: false }), /Votes are off/);
    assert.equal(await press("2"), "Skipped A");
    assert.match(await run({}), /Votes are off/);
    assert.match(await run({ enabled: true }), /Votes are on/);
    assert.match(await run({}), /Votes are on/);
  });
});
