import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Events } from "discord.js";
import { CustomClient } from "./Client";
import { Database } from "./database/Database";

describe("CustomClient", () => {
  let folder: string;

  // Loading the events opens the database, which must not be the real one
  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "client-"));
    Database.use(folder);
  });
  after(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("adds the guilds joined while offline and gives only the guilds the bot is in", async () => {
    Database.add("left-while-offline");
    const client = new CustomClient({ intents: [] });
    try {
      (client.guilds as unknown as { fetch: () => Promise<Map<string, unknown>> }).fetch = async () =>
        new Map([["joined-while-offline", {}]]);
      assert.deepEqual(await client.existingGuildCheck(), ["joined-while-offline"]);
      assert.ok(Database.guildList.includes("joined-while-offline"));
      // Its data stays: a guild missing from one answer of Discord is not proof the bot left it
      assert.ok(Database.guildList.includes("left-while-offline"));
    } finally {
      await client.destroy();
    }
  });

  it("listens to the events, without loading their tests", async () => {
    const client = new CustomClient({ intents: [] });
    try {
      client.initiateEvent();
      assert.equal(client.listenerCount(Events.MessageCreate), 1);
      const known = new Set<unknown>(Object.values(Events));
      assert.deepEqual(client.eventNames().filter((name) => !known.has(name)), []);
    } finally {
      await client.destroy();
    }
  });
});
