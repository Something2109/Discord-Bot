import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Command } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";

describe("mc-whitelist access", () => {
  let folder: string;
  const load = (name: string) => require(`./${name}`).default as Command;

  // Loading a command opens the database, which must not be the real one
  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "whitelist-"));
    Database.use(folder);
  });
  after(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("lets everyone read and only managers change", () => {
    assert.equal(load("list").permission, undefined);
    for (const name of ["add", "remove", "on", "off"]) assert.equal(load(name).permission, "ManageGuild", name);
  });

  it("checks the guild before a change from Discord or the web panel", () => {
    const { checkWhitelistGuild } = require("../../utils/mc-server/checkGuild");
    for (const name of ["add", "remove", "on", "off"]) assert.equal(load(name).before, checkWhitelistGuild, name);
  });

  it("refuses a change of the list of another guild than the one of the running world", async () => {
    const { checkWhitelistGuild } = require("../../utils/mc-server/checkGuild");
    const { server } = require("../../utils/mc-server/instance");
    const { ServerStatus } = require("../../utils/mc-server/Server");
    const G1 = "111111111111111111";
    const G2 = "222222222222222222";
    const world = server.world;
    server.world = `${G1}/a`;
    const check = (source: string, guildId?: string) => checkWhitelistGuild({ source, guildId, options: {} });
    try {
      assert.equal(await check("web", G2), "Server is not running");
      server.status = async () => ServerStatus.Online;
      assert.equal(await check("web", G2), "The server runs a world of another server");
      assert.equal(await check("discord", G2), "The server runs a world of another server");
      assert.equal(await check("web", G1), undefined);
      assert.equal(await check("discord", G1), undefined);
      assert.equal(await check("cli", G2), undefined);
      assert.equal(await check("web"), "Choose a server first");
    } finally {
      delete server.status;
      server.world = world;
    }
  });

  it("lists the whitelist of a guild only", async () => {
    const { server } = require("../../utils/mc-server/instance");
    const world = server.world;
    server.world = "old";
    const list = (source: string) => load("list").run({ source, options: {} } as never);
    try {
      assert.equal(await list("web"), "Choose a server first");
      assert.match(String(await list("cli")), /no world of a server/i);
    } finally {
      server.world = world;
    }
  });

  it("lists the whitelist of the guild asked for, or on the console of the guild of the world", async () => {
    const { server } = require("../../utils/mc-server/instance");
    const G1 = "111111111111111111";
    const G2 = "222222222222222222";
    for (const [guildId, name] of [[G1, "Steve"], [G2, "Alex"]]) {
      fs.mkdirSync(path.join(folder, guildId));
      fs.writeFileSync(path.join(folder, guildId, "whitelist.json"), JSON.stringify([{ uuid: "u", name }]));
    }
    const world = server.world;
    server.world = `${G1}/a`;
    server.directoryOf = (guildId: string) => path.join(folder, guildId);
    server.property = () => "true";
    const list = (source: string, guildId?: string) => load("list").run({ source, guildId, options: {} } as never);
    try {
      for (const source of ["web", "discord"]) {
        assert.match(String(await list(source, G1)), /1 player: Steve$/, source);
        assert.match(String(await list(source, G2)), /1 player: Alex$/, source);
      }
      assert.match(String(await list("cli", G2)), /1 player: Steve$/);
    } finally {
      delete server.directoryOf;
      delete server.property;
      server.world = world;
    }
  });

  it("never turns it off from Discord", () => {
    assert.deepEqual(load("off").surfaces, ["cli", "web"]);
  });
});
