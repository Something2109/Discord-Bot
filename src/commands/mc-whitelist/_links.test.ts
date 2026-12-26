import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AnyCommand, Result } from "../../utils/command/Command";
import { buildRows } from "../../utils/command/Components";
import { Database } from "../../utils/database/Database";
import type { ReplyMessage } from "../../utils/web/types";

const G1 = "111111111111111111";
const G2 = "222222222222222222";
const ANN = "333333333333333333";
const BOB = "444444444444444444";

describe("mc-whitelist links", () => {
  let folder: string;
  let instance: any;
  let world: string;
  let asked: string[];
  let players: string[];
  const load = (name: string) => require(`./${name}`).default as AnyCommand;

  const run = async (name: string, options = {}, user = ANN, manager = false, guildId = G1): Promise<Result> => {
    const context = {
      source: "discord",
      guildId,
      options,
      interaction: { user: { id: user }, memberPermissions: { has: () => manager } },
    } as never;
    return (await load(name).before?.(context)) ?? load(name).run(context);
  };
  const online = async (status: string) => {
    const { ServerStatus } = require("../../utils/mc-server/Server");
    instance.server.status = async () => ServerStatus[status];
  };
  const links = () => Database.minecraftLinks;

  // Loading a command opens the database, which must not be the real one
  beforeEach(async () => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "links-"));
    Database.use(folder);
    Database.add(G1);
    Database.add(G2);
    instance = require("../../utils/mc-server/instance");
    world = instance.server.world;
    instance.server.world = `${G1}/a`;
    asked = [];
    players = [];
    instance.whitelist.add = async (name: string) => (asked.push(name), players.push(name), `Added ${name}`);
    instance.whitelist.info = () => ({ enabled: true, players });
    await online("Online");
  });
  afterEach(() => {
    delete instance.whitelist.add;
    delete instance.whitelist.info;
    delete instance.server.status;
    instance.server.world = world;
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("links a player and adds it to the whitelist once approved", async () => {
    const reply = (await run("request", { name: " Big_Steve " })) as ReplyMessage;
    assert.match(reply.description, /<@3+> asks to join .* \*\*Big\\_Steve\*\*/);
    assert.deepEqual(reply.buttons!.map(({ command }) => command), [
      `mc-whitelist approve ${ANN} Big_Steve`,
      `mc-whitelist refuse ${ANN} Big_Steve`,
    ]);
    assert.doesNotThrow(() => buildRows(reply));
    assert.deepEqual([links().list(G1), asked], [[], []], "nothing before the approval");

    const approved = (await run("approve", { user: ANN, name: "Big_Steve" }, BOB, true)) as ReplyMessage;
    assert.match(approved.description, /now linked to .*\nAdded Big_Steve$/);
    assert.deepEqual(approved.buttons, []);
    assert.equal(links().playerOf(G1, ANN), "Big_Steve");
    assert.deepEqual(links().list(G1, false), []);
    assert.match(String(await run("approve", { user: ANN, name: "Big_Steve" }, BOB, true)), /already answered/);
  });

  it("needs Manage Server to answer a request", () => {
    for (const name of ["approve", "refuse"]) assert.equal(load(name).permission, "ManageGuild", name);
  });

  it("only links while the server is stopped, with a button to add the player later", async () => {
    await online("Offline");
    await run("request", { name: "Steve" });
    const reply = (await run("approve", { user: ANN, name: "Steve" }, BOB, true)) as ReplyMessage;
    assert.match(reply.description, /Not in the whitelist yet: Server is not running/);
    assert.deepEqual(reply.buttons!.map(({ command }) => command), ["mc-whitelist add Steve"]);
    assert.deepEqual(asked, []);
    assert.equal(links().playerOf(G1, ANN), "Steve");
  });

  it("does not approve another name than the one on the button", async () => {
    await run("request", { name: "Steve" });
    await run("request", { name: "Herobrine" });
    assert.match(String(await run("approve", { user: ANN, name: "Steve" }, BOB, true)), /replaced/);
    assert.match(String(await run("refuse", { user: ANN, name: "Steve" }, BOB, true)), /replaced/);
    assert.match(String(await run("approve", { user: ANN, name: "Herobrine" }, BOB, true, G2)), /already answered/);
    assert.deepEqual(asked, []);
  });

  it("gives a player to one user only, whatever the case", async () => {
    await run("request", { name: "Steve" });
    await run("request", { name: "steve" }, BOB);
    await run("approve", { user: ANN, name: "Steve" }, BOB, true);
    assert.match(String(await run("approve", { user: BOB, name: "steve" }, BOB, true)), /already linked to <@3+>/);
    assert.match(String(await run("request", { name: "STEVE" }, BOB)), /already linked/);
    assert.equal(links().playerOf(G1, BOB), undefined);
    // Another server has its own links
    assert.equal(typeof (await run("request", { name: "Steve" }, BOB, false, G2)), "object");
  });

  it("tells the player linked before when it changes", async () => {
    links().approve(G1, { userId: ANN, player: "Old" });
    assert.match(((await run("request", { name: "New" })) as ReplyMessage).description, /Linked now to Old/);
    assert.equal(links().playerOf(G1, ANN), "Old", "kept until approved");
    const reply = (await run("approve", { user: ANN, name: "New" }, BOB, true)) as ReplyMessage;
    assert.match(reply.description, /Old, their player before/);
    assert.deepEqual(links().list(G1), [{ userId: ANN, player: "New" }]);
  });

  it("refuses a request, and a name that could be a command", async () => {
    assert.match(String(await run("request", { name: "Steve op" })), /not a player name/);
    await run("request", { name: "Steve" });
    assert.match(String(await run("refuse", { user: ANN, name: "Steve" }, BOB, true)), /Refused/);
    assert.deepEqual([links().list(G1), links().list(G1, false)], [[], []]);
  });

  it("removes a link for its user or Manage Server, and lists them", async () => {
    links().approve(G1, { userId: ANN, player: "Steve" });
    await run("request", { name: "Alex" }, BOB);
    const list = (await run("links")) as ReplyMessage;
    assert.deepEqual(list.fields, [
      { name: "Linked (1)", value: `Steve: <@${ANN}>` },
      { name: "Waiting (1)", value: `Alex: <@${BOB}>` },
    ]);
    assert.match(String(await run("unlink", { user: ANN }, BOB)), /Only Manage Server/);
    assert.match(String(await run("unlink", { user: ANN }, BOB, true)), /no longer linked/);
    assert.match(String(await run("unlink")), /is not linked/);
    assert.match(String(await run("links", {}, ANN, false, G2)), /Nobody is linked/);
  });
});
