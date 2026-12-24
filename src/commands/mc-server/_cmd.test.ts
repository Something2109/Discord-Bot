import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Command } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";

describe("mc-server cmd", () => {
  let folder: string;

  // Loading a command opens the database, which must not be the real one
  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "cmd-"));
    Database.use(folder);
  });
  after(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("refuses a change of the whitelist of another guild than the one of the running world", async () => {
    const cmd = require("./cmd").default as Command;
    const { server } = require("../../utils/mc-server/instance");
    const { ServerStatus } = require("../../utils/mc-server/Server");
    const G1 = "111111111111111111";
    const G2 = "222222222222222222";
    const world = server.world;
    server.world = `${G1}/a`;
    server.status = async () => ServerStatus.Online;
    server.ask = async () => assert.fail("sent to the server");
    const run = (command: string, guildId?: string) =>
      cmd.run({ source: "web", guildId, options: { command } } as never);
    try {
      assert.equal(await run("whitelist add Steve", G2), "The server runs a world of another server");
      assert.equal(await run("whitelist off", G2), "The server runs a world of another server");
      assert.equal(await run("whitelist add Steve"), "Choose a server first");
    } finally {
      delete server.status;
      delete server.ask;
      server.world = world;
    }
  });
});
