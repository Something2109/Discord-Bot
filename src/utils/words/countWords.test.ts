import assert from "node:assert/strict";
import { GuildData } from "../database/GuildData";
import { SqliteStore } from "../database/Store";
import { countWords, planWords } from "./countWords";

describe("countWords", () => {
  let store: SqliteStore;
  let data: GuildData;
  const at = (seconds: number) => new Date(2026, 11, 23, 12, 0, seconds);
  const say = (text: string, seconds = 0, { user = "u1", channels = ["c1"], roles = [] as string[] } = {}) =>
    countWords(data, { text, userId: user, channelIds: channels, roleIds: roles }, at(seconds));
  const total = (word: string) => data.words.wordList().find((item) => item.word === word)?.count;

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild("g1");
    data = new GuildData("g1", store);
    data.words.add("bad");
    data.words.add("worse");
    // Answered every time, unless a test sets less
    data.chances.set(100);
  });
  afterEach(() => store.db.close());

  it("counts every time without a cooldown", () => {
    assert.deepEqual(say("bad bad"), ["bad", "bad"]);
    assert.deepEqual(say("bad"), ["bad"]);
    assert.equal(total("bad"), 3);
  });

  it("counts a word once for each user, and answers once for the whole server, during its cooldown", () => {
    data.wordRules.setCooldown(60);
    assert.deepEqual(say("bad bad bad"), ["bad"]);
    assert.deepEqual(say("bad", 59), []);
    // Counted for another user, but the bot stays silent for everyone and every word
    assert.deepEqual(say("bad", 59, { user: "u2" }), []);
    assert.deepEqual(say("bad worse", 59), []);
    assert.deepEqual(say("worse", 60, { user: "u2" }), ["worse"]);
    assert.deepEqual(say("bad", 60), []);
    assert.equal(total("bad"), 3);
    assert.equal(total("worse"), 2);
  });

  it("answers every word of a message at once, and waits only for its own words", () => {
    data.wordRules.setCooldown(60);
    data.wordRules.setCooldown(30, { word: "worse" });
    assert.deepEqual(say("bad worse"), ["bad", "worse"]);
    data.wordRules.setCooldown(0);
    // The cooldown of a word is shared by everyone, the other words are free
    assert.deepEqual(say("worse bad", 10, { user: "u2" }), ["bad"]);
    assert.deepEqual(say("worse", 30, { user: "u3" }), ["worse"]);
  });

  it("follows a change of the cooldown at once", () => {
    data.wordRules.setCooldown(3600);
    say("bad");
    data.wordRules.setCooldown(10);
    assert.deepEqual(say("bad", 10), ["bad"]);
    data.wordRules.setCooldown(0);
    assert.deepEqual(say("bad bad", 11), ["bad", "bad"]);
  });

  it("starts afresh once the cooldown was off", () => {
    data.wordRules.setCooldown(60);
    say("bad");
    data.wordRules.setCooldown(0);
    say("bad", 1);
    data.wordRules.setCooldown(60);
    assert.deepEqual(say("bad", 2), ["bad"]);
  });

  it("counts nothing and starts no wait when saving fails", () => {
    data.wordRules.setCooldown(60);
    store.db.exec("CREATE TRIGGER full BEFORE INSERT ON word_day BEGIN SELECT RAISE(ABORT, 'full'); END");
    assert.throws(() => say("bad"), /full/);
    assert.equal(total("bad"), 0);
    store.db.exec("DROP TRIGGER full");
    assert.deepEqual(say("bad", 1), ["bad"]);
  });

  it("leaves out the exempt channels, their threads and the exempt roles", () => {
    data.wordRules.addExempt({ kind: "channel", id: "c9" });
    data.wordRules.addExempt({ kind: "role", id: "r9" });
    assert.deepEqual(say("bad", 0, { channels: ["c9"] }), []);
    assert.deepEqual(say("bad", 0, { channels: ["thread", "c9"] }), []);
    assert.deepEqual(say("bad", 0, { roles: ["r1", "r9"] }), []);
    // A channel and a role are never mixed up
    assert.deepEqual(say("bad", 0, { channels: ["r9"], roles: ["c9"] }), ["bad"]);
    assert.equal(total("bad"), 1);
  });

  it("waits by the cooldown of a word for everyone, and of a user for that user", () => {
    data.wordRules.setCooldown(60);
    data.wordRules.setCooldown(0, { word: "worse" });
    data.wordRules.setCooldown(10, { userId: "u2" });
    assert.deepEqual(say("bad worse worse"), ["bad", "worse", "worse"]);
    assert.deepEqual(say("bad worse", 30), ["worse"]);
    // The cooldown of a user is only theirs, and wins over the one of the word
    assert.deepEqual(say("bad", 0, { user: "u2" }), ["bad"]);
    assert.deepEqual(say("bad", 9, { user: "u2" }), []);
    assert.deepEqual(say("bad", 10, { user: "u2" }), ["bad"]);
    // A word without a cooldown starts waiting from the first time after one is set
    data.wordRules.setCooldown(120, { word: "worse" });
    assert.deepEqual(say("worse", 31), ["worse"]);
    assert.deepEqual(say("worse", 100, { user: "u3" }), []);
    assert.deepEqual(say("bad", 100, { user: "u3" }), ["bad"]);
    assert.deepEqual(say("worse", 100, { user: "u2" }), ["worse"]);
    assert.deepEqual(say("worse", 151), ["worse"]);
    assert.equal(total("worse"), 7);
  });

  it("answers by the chance, starting the wait only for an answer", () => {
    data.wordRules.setCooldown(60);
    data.chances.set(50);
    assert.deepEqual(countWords(data, { text: "bad", userId: "u1", channelIds: [], roleIds: [] }, at(0), 0.5), []);
    // Counted, but the bot was silent: the next user is answered
    assert.equal(total("bad"), 1);
    assert.deepEqual(countWords(data, { text: "bad", userId: "u2", channelIds: [], roleIds: [] }, at(1), 0.49), [
      "bad",
    ]);
    assert.deepEqual(say("worse", 2, { user: "u3" }), []);
  });

  it("plans without counting nor waiting, telling how long is left", () => {
    data.wordRules.setCooldown(60);
    say("bad");
    const cooldown = { seconds: 60, scope: {} };
    const plan = planWords(data, { text: "bad worse worse", userId: "u1", channelIds: ["c1"], roleIds: [] }, at(20));
    assert.equal(plan.exempt, false);
    assert.deepEqual(plan.words, [
      { word: "bad", times: 0, answered: false, cooldown, countLeft: 40000, answerLeft: 40000 },
      { word: "worse", times: 1, answered: false, cooldown, countLeft: 0, answerLeft: 40000 },
    ]);
    assert.equal(total("worse"), 0);
    data.wordRules.addExempt({ kind: "channel", id: "c9" });
    assert.equal(planWords(data, { text: "bad", userId: "u1", channelIds: ["c9"], roleIds: [] }).exempt, true);
  });
});
