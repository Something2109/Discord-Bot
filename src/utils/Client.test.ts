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
