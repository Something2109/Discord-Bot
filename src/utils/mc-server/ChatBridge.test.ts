import assert from "node:assert/strict";
import { chatLinks } from "../database/ChatLinks";
import { SqliteStore } from "../database/Store";
import { ChatBridge } from "./ChatBridge";

describe("ChatBridge", () => {
  let store: SqliteStore;
  let bridge: ChatBridge;
  let sent: { channel: string; text: string }[];
  let said: string[];
  let failing: Record<string, Error>;
  let updates: string | undefined;

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    ["g1", "g2", "g3"].forEach((id) => store.addGuild(id));
    const links = chatLinks(store);
    links.set("g1", "c1");
    links.set("g2", "c2");
    links.set("g3", "c3");
    sent = [];
    said = [];
    failing = {};
    updates = undefined;
    bridge = new ChatBridge({
      links,
      server: { world: "survival", chat: (author, text) => said.push(`${author}: ${text}`) > 0 },
      canUse: (guildId) => guildId !== "g3",
      send: async (channel, text) => {
        if (failing[channel]) throw failing[channel];
        sent.push({ channel, text });
      },
      updatesChannel: () => updates,
    });
  });
  afterEach(async () => {
    await bridge.flush();
    store.db.close();
  });

  const chat = (text: string, player = "Steve") => bridge.fromGame({ type: "chat", player, text });
  const texts = (channel: string) => sent.filter((item) => item.channel === channel).map(({ text }) => text);

  it("tells the game in every linked channel allowed to use the world", async () => {
    bridge.fromGame({ type: "join", player: "Steve" });
    chat("hi");
    bridge.fromGame({ type: "death", player: "Steve", text: "Steve drowned" });
    bridge.fromGame({ type: "advancement", player: "Steve", text: "Steve has made the advancement [Stone Age]" });
    bridge.fromGame({ type: "leave", player: "Steve" });
    assert.deepEqual(sent, [], "gathered first");
    await bridge.flush();

    const text =
      "Steve joined the game\n**Steve**: hi\nSteve drowned\n" +
      "Steve has made the advancement \\[Stone Age\\]\nSteve left the game";
    assert.deepEqual(texts("c1"), [text]);
    assert.deepEqual(texts("c2"), [text]);
    assert.deepEqual(texts("c3"), [], "another world");
  });

  it("does not tell who joins twice in the channel of the updates", async () => {
    updates = "c1";
    bridge.fromGame({ type: "join", player: "Steve" });
    chat("hi");
    await bridge.flush();
    assert.deepEqual(texts("c1"), ["**Steve**: hi"]);
    assert.deepEqual(texts("c2"), ["Steve joined the game\n**Steve**: hi"]);
  });

  it("shows the text as it was typed, and links that still work", async () => {
    chat("**b** _i_ <@123> [x](https://evil.example) `c`", "Steve_01");
    chat("https://example.com/a_b_c ok_");
    await bridge.flush();
    assert.equal(
      texts("c1")[0],
      "**Steve\\_01**: \\*\\*b\\*\\* \\_i\\_ \\<@123\\> \\[x\\](https://evil.example) \\`c\\`\n" +
        "**Steve**: https://example.com/a_b_c ok\\_"
    );
  });

  it("does not let a link carry formatting", async () => {
    chat("https://x.y<[nitro](https://evil.example)");
    chat("https://a<@123> https://b**c** https://d||e||");
    chat("one\u2028two");
    await bridge.flush();
    assert.deepEqual(texts("c1")[0].split("\n"), [
      "**Steve**: https://x.y\\<\\[nitro\\](https://evil.example)",
      "**Steve**: https://a\\<@123\\> https://b\\*\\*c\\*\\* https://d\\|\\|e\\|\\|",
      "**Steve**: one two",
    ]);
  });

  it("keeps a link made while the old channel fails", async () => {
    (bridge as any).options.send = async (channel: string) => {
      if (channel !== "c1") return;
      chatLinks(store).set("g1", "new");
      throw Object.assign(new Error("Unknown Channel"), { code: 10003 });
    };
    chat("hi");
    await bridge.flush();
    assert.equal(chatLinks(store).get("g1"), "new");
  });

  it("does not stop the message of Discord when the game fails", () => {
    (bridge as any).options.server.chat = () => {
      throw new Error("broken");
    };
    assert.equal(bridge.fromDiscord({ guildId: "g1", channelId: "c1", author: "Alex", text: "hi" }), false);
  });

  it("puts many lines in few messages, losing none", async () => {
    for (let i = 0; i < 40; i++) chat(`${i} ${"a".repeat(200)}`);
    await bridge.flush();
    const messages = texts("c1");
    assert.ok(messages.length <= 6, String(messages.length));
    assert.ok(messages.every((text) => text.length <= 2000));
    const numbers = messages.flatMap((text) => text.split("\n")).map((line) => Number(line.split(" ")[1]));
    assert.deepEqual(numbers, Array.from({ length: 40 }, (_, i) => i));
  });

  it("goes on when a channel refuses, and forgets a deleted one", async () => {
    failing.c1 = Object.assign(new Error("Missing Access"), { code: 50001 });
    failing.c2 = Object.assign(new Error("Unknown Channel"), { code: 10003 });
    store.addGuild("g4");
    chatLinks(store).set("g4", "c4");
    chat("hi");
    await bridge.flush();
    assert.deepEqual(texts("c4"), ["**Steve**: hi"]);
    assert.equal(chatLinks(store).get("g1"), "c1");
    assert.equal(chatLinks(store).get("g2"), undefined);
  });

  it("tells the game only what is written in the linked channel", () => {
    const from = (guildId: string, channelId: string) =>
      bridge.fromDiscord({ guildId, channelId, author: "Alex", text: "hi" });
    from("g1", "other");
    from("g3", "c3");
    from("none", "c1");
    assert.deepEqual(said, []);
    from("g1", "c1");
    assert.deepEqual(said, ["Alex: hi"]);
  });
});

describe("chat links", () => {
  it("keeps one channel for each guild, until it is removed", () => {
    const store = new SqliteStore(":memory:");
    store.addGuild("g1");
    const links = chatLinks(store);
    links.set("g1", "c1");
    links.set("g1", "c2");
    assert.deepEqual(links.list(), [{ guildId: "g1", channelId: "c2" }]);
    assert.equal(links.remove("g1"), true);
    assert.equal(links.remove("g1"), false);

    links.set("g1", "c1");
    store.removeGuild("g1");
    assert.deepEqual(links.list(), []);
    store.db.close();
  });
});
