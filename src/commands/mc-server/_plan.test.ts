import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PermissionFlagsBits } from "discord.js";
import type { AnyCommand, Result } from "../../utils/command/Command";
import { buildRows } from "../../utils/command/Components";
import { CommandRules } from "../../utils/command/Rules";
import { Database } from "../../utils/database/Database";
import type { ReplyMessage } from "../../utils/web/types";

const G1 = "111111111111111111";
const G2 = "222222222222222222";

describe("mc-server plan", () => {
  let folder: string;
  let instance: typeof import("../../utils/mc-server/instance");
  const command = (name: string) => require(`./plan/${name}`).default as AnyCommand;

  type Who = { user?: string; manager?: boolean; guildId?: string; missing?: bigint };
  const run = async (name: string, options: object, who: Who = {}): Promise<Result> => {
    const { user = "1", manager = false, guildId = G1, missing } = who;
    const context = {
      source: "discord",
      guildId,
      options,
      interaction: {
        user: { id: user },
        channelId: "c1",
        channel: { isThread: () => false },
        guildId,
        inGuild: () => true,
        member: { roles: [] },
        memberPermissions: { has: () => manager },
        appPermissions: { has: (flags: bigint[]) => !missing || !flags.includes(missing) },
      },
    } as never;
    return (await command(name).before?.(context)) ?? command(name).run(context);
  };
  const plans = () => Database.gamePlans.list(G1);

  // Loading a command opens the database, which must not be the real one
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "plan-"));
    Database.use(folder);
    Database.add(G1);
    Database.add(G2);
    instance = require("../../utils/mc-server/instance");
  });
  afterEach(() => {
    CommandRules.store = undefined;
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("makes a plan its author joins, with buttons for the others", async () => {
    const reply = (await run("new", { time: "20:00" })) as ReplyMessage;
    const [plan] = plans();
    assert.deepEqual([plan.channelId, plan.authorId, plan.players, plan.world], ["c1", "1", ["1"], ""]);
    assert.match(reply.description, /<t:\d+:F>/);
    assert.deepEqual(reply.buttons!.map((button) => button.command), [
      `mc-server plan join ${plan.id}`,
      `mc-server plan leave ${plan.id}`,
      `mc-server plan cancel ${plan.id}`,
    ]);
    assert.doesNotThrow(() => buildRows(reply));

    const joined = (await run("join", { number: plan.id }, { user: "2" })) as ReplyMessage;
    assert.deepEqual(joined.fields![1], { name: "Players (2)", value: "<@1> <@2>" });
    const left = (await run("leave", { number: plan.id }, { user: "1" })) as ReplyMessage;
    assert.deepEqual(left.fields![1], { name: "Players (1)", value: "<@2>" });
  });

  it("refuses a bad time, an unknown world, a channel it cannot post in, and too many plans", async () => {
    assert.match(String(await run("new", { time: "later" })), /Give a time/);
    assert.match(String(await run("new", { time: "20:00", world: "nothing" })), /No world matches/);
    const missing = PermissionFlagsBits.SendMessages;
    assert.match(String(await run("new", { time: "20:00" }, { missing })), /needs to see/);
    assert.deepEqual(plans(), []);
    for (let i = 0; i < 10; i++) await run("new", { time: "20:00" });
    assert.match(String(await run("new", { time: "20:00" })), /at most 10/);
  });

  it("is only for who may start the server", async () => {
    const rules = Database.commandRules;
    CommandRules.store = rules;
    rules.change(G1, "mc-server.start", { roles: ["r1"] });
    assert.match(String(await run("new", { time: "20:00" })), /needs one of the roles/);
    assert.deepEqual(plans(), []);
  });

  it("is cancelled by its author or Manage Server, only in its server", async () => {
    await run("new", { time: "20:00" });
    const number = plans()[0].id;
    assert.match(String(await run("cancel", { number }, { user: "2" })), /Only who made/);
    assert.match(String(await run("cancel", { number }, { manager: true, guildId: G2 })), /There is no plan/);
    assert.match(String(await run("join", { number }, { guildId: G2 })), /There is no plan/);
    assert.match(String(await run("cancel", { number })), /Cancelled/);
    assert.match(String(await run("join", { number })), /There is no plan/);
    await run("new", { time: "20:00" });
    assert.match(String(await run("cancel", { number: plans()[0].id }, { user: "2", manager: true })), /Cancelled/);
    assert.match(String(await run("list", {})), /There is no plan/);
  });

  it("starts the server only if it is free, for a world of its guild", async () => {
    const { startPlan } = require("../../utils/plans/startPlan") as typeof import("../../utils/plans/startPlan");
    const { ServerStatus } = require("../../utils/mc-server/Server") as typeof import("../../utils/mc-server/Server");
    const { server, worlds } = instance as any;
    const world = server.world;
    let status = ServerStatus.Online;
    let started = 0;
    server.status = async () => status;
    server.start = async () => (started++, ServerStatus.Starting);
    worlds.find = (id: string) => ({ id, name: "Survival" });
    try {
      server.world = `${G2}/other`;
      assert.match(await startPlan({ guildId: G1, world: "" }), /another Discord server/);
      server.world = `${G1}/survival`;
      assert.match(await startPlan({ guildId: G1, world: "" }), /already runs/);
      assert.match(await startPlan({ guildId: G1, world: `${G1}/creative` }), /runs another world/);
      assert.equal(started, 0);
      status = ServerStatus.Offline;
      assert.match(await startPlan({ guildId: G1, world: `${G1}/creative` }), /starting with Survival/);
      assert.equal(started, 1);
      assert.equal(server.world, `${G1}/creative`);
      worlds.find = () => "No world matches";
      assert.match(await startPlan({ guildId: G1, world: "gone" }), /cannot start: No world/);
      assert.equal(started, 1);
    } finally {
      delete server.status;
      delete server.start;
      delete worlds.find;
      server.world = world;
    }
  });
});
