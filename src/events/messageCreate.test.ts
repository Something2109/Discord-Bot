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
    data.chances.set(100, { word: "bad" });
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

  type Answer = { content: string; files?: string[]; allowedMentions: { users: string[]; repliedUser: boolean } };

  /** @returns How many times the bot replied. */
  type Where = { id?: string; parentId?: string; roles?: string[] | null; content?: string; bot?: boolean };
  async function say(where: Where = {}) {
    return (await answers(where)).length;
  }

  async function answers({
    id = "c1",
    parentId = undefined as string | undefined,
    roles = [] as string[] | null,
    content = "bad",
    bot = false,
  }: Where = {}) {
    const replies: Answer[] = [];
    await execute({
      guild: { id: "g1" },
      content,
      // Not a person talking: the chat of the game is left out of this test
      system: true,
      author: { id: "u1", bot, toString: () => "<@u1>" },
      client: { user: { id: "bot" } },
      channelId: id,
      channel: { id, parentId: parentId ?? "category", isThread: () => parentId !== undefined },
      member: roles && { roles: { cache: new Map(roles.map((role) => [role, {}])) } },
      reply: async (answer: Answer) => replies.push(answer),
    } as never);
    return replies;
  }

  it("answers a counted word, also without the member", async () => {
    assert.equal(await say(), 1);
    assert.equal(await say({ roles: null }), 1);
    assert.equal(Database.get("g1")!.words.ranking()[0].count, 2);
  });

  it("neither counts nor answers another bot, which could answer back forever", async () => {
    const before = Database.get("g1")!.words.ranking()[0]?.count ?? 0;
    assert.equal(await say({ bot: true }), 0);
    assert.equal(Database.get("g1")!.words.ranking()[0]?.count ?? 0, before);
  });

  it("cuts an answer longer than Discord takes", async () => {
    const data = Database.get("g1")!;
    data.words.add("long");
    data.chances.set(100, { word: "long" });
    data.sentences.add("x".repeat(1999));
    const long = data.sentences.all().find(({ sentence }) => sentence.length === 1999)!;
    data.sentences.bind(["long"], [long.id]);
    const [answer] = await answers({ content: "long" });
    assert.ok(answer.content.length <= 2000, String(answer.content.length));
  });

  it("stays silent in an exempt channel, its threads and for an exempt role", async () => {
    assert.equal(await say({ id: "c9" }), 0);
    assert.equal(await say({ id: "t1", parentId: "c9" }), 0);
    assert.equal(await say({ roles: ["r9"] }), 0);
    assert.equal(await say({ id: "t2", parentId: "c1" }), 1);
  });

  it("tags the author of a word without users", async () => {
    const [answer] = await answers();
    assert.match(answer.content, /<@u1>$/);
    assert.deepEqual(answer.allowedMentions, { users: ["u1"], repliedUser: true });
  });

  it("tags the users of the said word instead of the author", async () => {
    const data = Database.get("g1")!;
    data.words.add("hieu");
    data.chances.set(100, { word: "hieu" });
    data.mentions.add("hieu", "u7");
    data.mentions.add("hieu", "u8");
    const [answer] = await answers({ content: "hieu" });
    assert.match(answer.content, /<@u7> <@u8>$/);
    assert.doesNotMatch(answer.content, /<@u1>/);
    assert.deepEqual(answer.allowedMentions, { users: ["u7", "u8"], repliedUser: false });
    // The author still said the word
    assert.equal(data.words.ranking("hieu")[0].id, "u1");
  });

  it("answers a word with users only by its own replies, or else only tags", async () => {
    const data = Database.get("g1")!;
    data.sentences.add("For anyone");
    data.words.add("quiet");
    data.chances.set(100, { word: "quiet" });
    data.mentions.add("quiet", "u7");
    const [tagOnly] = await answers({ content: "quiet" });
    assert.equal(tagOnly.content, "<@u7>");
    assert.deepEqual(tagOnly.files, []);

    data.sentences.add("Hush");
    const hush = data.sentences.all().find(({ sentence }) => sentence === "Hush")!;
    data.sentences.bind(["quiet"], [hush.id]);
    const [own] = await answers({ content: "quiet" });
    assert.equal(own.content, "Hush, <@u7>");
  });

  it("still counts a word but does not answer it without the chance", async () => {
    const data = Database.get("g1")!;
    data.words.add("rare");
    data.chances.set(0, { word: "rare" });
    assert.equal(await say({ content: "rare" }), 0);
    assert.equal(data.words.ranking("rare")[0].count, 1);
    data.chances.set(100, { word: "rare" });
    assert.equal(await say({ content: "rare" }), 1);
  });

  it("answers a word without its own chance 1% of the times", async () => {
    Database.get("g1")!.words.add("usual");
    const random = Math.random;
    try {
      Math.random = () => 0.0099;
      assert.equal(await say({ content: "usual" }), 1);
      Math.random = () => 0.01;
      assert.equal(await say({ content: "usual" }), 0);
    } finally {
      Math.random = random;
    }
  });
});
