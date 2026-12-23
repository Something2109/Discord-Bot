import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Database } from "../utils/database/Database";

describe("messageCreate", () => {
  let folder: string;
  let execute: (message: never) => Promise<void>;
  let bridge: { fromDiscord: unknown };
  let fromDiscord: unknown;

  // Loading the event opens the database, which must not be the real one
  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "message-"));
    Database.use(folder);
    Database.add("g1");
    bridge = require("../utils/mc-server/instance").chatBridge;
    fromDiscord = bridge.fromDiscord;
    bridge.fromDiscord = () => {};
    execute = require("./messageCreate").execute;

    const data = Database.get("g1")!;
    data.words.add("bad");
    data.wordRules.addExempt({ kind: "channel", id: "c9" });
    data.wordRules.addExempt({ kind: "role", id: "r9" });
  });
  after(() => {
    bridge.fromDiscord = fromDiscord;
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  /** @returns How many times the bot replied. */
  async function say({ id = "c1", parentId = undefined as string | undefined, roles = [] as string[] | null } = {}) {
    let replies = 0;
    await execute({
      guild: { id: "g1" },
      content: "bad",
      // Not a person talking: the chat of the game is left out of this test
      system: true,
      author: { id: "u1", bot: false },
      client: { user: { id: "bot" } },
      channelId: id,
      channel: { id, parentId: parentId ?? "category", isThread: () => parentId !== undefined },
      member: roles && { roles: { cache: new Map(roles.map((role) => [role, {}])) } },
      reply: async () => replies++,
    } as never);
    return replies;
  }

  it("answers a counted word, also without the member", async () => {
    assert.equal(await say(), 1);
    assert.equal(await say({ roles: null }), 1);
    assert.equal(Database.get("g1")!.words.ranking()[0].count, 2);
  });

  it("stays silent in an exempt channel, its threads and for an exempt role", async () => {
    assert.equal(await say({ id: "c9" }), 0);
    assert.equal(await say({ id: "t1", parentId: "c9" }), 0);
    assert.equal(await say({ roles: ["r9"] }), 0);
    assert.equal(await say({ id: "t2", parentId: "c1" }), 1);
  });
});
