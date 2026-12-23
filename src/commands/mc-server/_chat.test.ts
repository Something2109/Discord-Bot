import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PermissionFlagsBits } from "discord.js";
import { Database } from "../../utils/database/Database";
import chat from "./chat";

describe("mc-server chat", () => {
  let folder: string;

  const run = (enabled: boolean, missing?: bigint, thread = false) =>
    chat.run({
      source: "discord",
      guildId: "g1",
      options: { enabled },
      interaction: {
        channelId: "c1",
        channel: { isThread: () => thread },
        appPermissions: { has: (flags: bigint[]) => !flags.includes(missing ?? 0n) },
      },
    } as never);

  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "chat-"));
    Database.use(folder);
    Database.add("g1");
  });
  after(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("is only on Discord, for Manage Server", () => {
    assert.deepEqual(chat.surfaces, ["discord"]);
    assert.equal(chat.permission, "ManageGuild");
  });

  it("links and unlinks the channel", async () => {
    assert.match(String(await run(true)), /^This channel now shares the chat/);
    assert.equal(Database.chatLinks.get("g1"), "c1");
    assert.match(String(await run(false)), /no longer/);
    assert.equal(Database.chatLinks.get("g1"), undefined);
    assert.match(String(await run(false)), /No channel/);
  });

  it("refuses a channel the bot cannot write in", async () => {
    assert.match(String(await run(true, PermissionFlagsBits.SendMessages)), /cannot send messages/);
    assert.match(String(await run(true, PermissionFlagsBits.ViewChannel)), /cannot send messages/);
    assert.match(String(await run(true, PermissionFlagsBits.SendMessagesInThreads, true)), /cannot send messages/);
    assert.equal(Database.chatLinks.get("g1"), undefined);
  });
});
