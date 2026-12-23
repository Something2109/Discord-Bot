import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readOptions, tokenize } from "../../utils/command/Cli";
import type { Reply } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import check from "./check";

describe("word ranking check", () => {
  let folder: string;

  const run = async (line: string, channelId?: string) => {
    const options = readOptions(check.options, tokenize(line));
    if (typeof options === "string") return options;
    const interaction = channelId && { user: { id: "999" }, channelId, channel: { isThread: () => false } };
    const result = await check.run({ source: "cli", guildId: "g1", options, interaction } as never);
    return typeof result === "string" ? result : (result as Reply).description;
  };

  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "check-"));
    Database.use(folder);
    Database.add("g1");
    const data = Database.get("g1")!;
    data.words.add("bad");
    data.words.add("hieu");
    data.sentences.add("Hush");
    data.mentions.add("hieu", "777");
    data.chances.set(100);
  });
  after(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("tells there is no tracked word", async () => {
    assert.equal(await run('"hello there"'), "Không có từ nào được theo dõi trong câu này.");
    assert.equal(await run('"hello there" "" en'), "No tracked word in this text.");
    assert.equal(await run('hi "" fr'), "The language must be vi or en.");
  });

  it("tells what the bot would do, in both languages, saving nothing", async () => {
    const vi = await run('"bad hieu" <@111>');
    assert.match(vi, /\*\*bad\*\*: được đếm 1 lần, bot trả lời/);
    assert.match(vi, /Tỉ lệ trả lời: 100%/);
    // The word with a user tagged takes only its own replies
    assert.match(vi, /Không có reply: chỉ tag/);
    assert.match(vi, /Tag: <@777> \(người được gắn\)/);

    const en = await run("bad <@111> en");
    assert.match(en, /\*\*bad\*\*: counted 1 time, answered/);
    assert.match(en, /Picked at random from: 1\. Hush/);
    assert.match(en, /Tagged: <@111> \(the author\)/);
    assert.deepEqual(Database.get("g1")!.words.ranking(), []);
  });

  it("tells how long the bot stays silent", async () => {
    const data = Database.get("g1")!;
    data.wordRules.setCooldown(600);
    data.cooldown.start({ word: "bad", userId: "111" }, true, Date.now());
    data.cooldown.start({}, false, Date.now());
    const vi = await run("bad <@111>");
    assert.match(vi, /\*\*bad\*\*: không được đếm: <@111> vừa nói, còn chờ (9 phút \d+ giây|10 phút)/);
    assert.match(vi, /Bot sẽ không trả lời\./);
    const en = await run("bad <@222> en");
    assert.match(en, /\*\*bad\*\*: counted 1 time, silent: the cooldown of the server has (9m \d+s|10m) left/);
    data.wordRules.setCooldown(0);
  });

  it("tells an exempt channel, the one it is run in", async () => {
    Database.get("g1")!.wordRules.addExempt({ kind: "channel", id: "c9" });
    assert.match(await run("bad", "c9"), /Kênh hoặc role này được miễn: không đếm, không trả lời\./);
    assert.match(await run("bad", "c1"), /Người nói: <@999>/);
  });
});
