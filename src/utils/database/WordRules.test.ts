import assert from "node:assert/strict";
import { WordList } from "./Lists";
import { SqliteStore } from "./Store";
import { WordRules } from "./WordRules";

describe("WordRules", () => {
  let store: SqliteStore;
  let rules: WordRules;

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild("g1");
    store.addGuild("g2");
    rules = new WordRules(store, "g1");
  });
  afterEach(() => store.db.close());

  it("has no cooldown until one is set, only in its guild", () => {
    assert.equal(rules.cooldown, 0);
    rules.setCooldown(30);
    rules.setCooldown(45);
    assert.equal(rules.cooldown, 45);
    assert.equal(new WordRules(store, "g2").cooldown, 0);
  });

  it("keeps the exemptions of its guild, once each", () => {
    assert.equal(rules.addExempt({ kind: "channel", id: "1" }), true);
    assert.equal(rules.addExempt({ kind: "channel", id: "1" }), false);
    assert.equal(rules.addExempt({ kind: "role", id: "1" }), true);
    assert.deepEqual(new WordRules(store, "g2").exempt(), []);
    assert.equal(rules.removeExempt({ kind: "channel", id: "1" }), true);
    assert.equal(rules.removeExempt({ kind: "channel", id: "1" }), false);
    assert.deepEqual(rules.exempt(), [{ kind: "role", id: "1" }]);
  });

  it("goes with the guild", () => {
    rules.setCooldown(30);
    rules.addExempt({ kind: "role", id: "1" });
    store.removeGuild("g1");
    store.addGuild("g1");
    assert.equal(rules.cooldown, 0);
    assert.deepEqual(rules.exempt(), []);
  });

  describe("cooldown of a word or a user", () => {
    let words: WordList;
    beforeEach(() => {
      words = new WordList(store, "g1");
      words.add("bad");
      words.add("worse");
      rules.setCooldown(60);
    });

    it("takes the closest one: user and word, then user, then word, then the server", () => {
      rules.setCooldown(10, { userId: "u1" });
      rules.setCooldown(20, { word: "bad" });
      rules.setCooldown(30, { word: "bad", userId: "u1" });
      let cooldowns = rules.cooldownOf();
      assert.deepEqual(cooldowns.of("bad", "u1"), { seconds: 30, scope: { word: "bad", userId: "u1" } });
      assert.deepEqual(cooldowns.of("bad", "u2"), { seconds: 20, scope: { word: "bad" } });
      assert.deepEqual(cooldowns.of("worse", "u1"), { seconds: 10, scope: { userId: "u1" } });
      assert.deepEqual(cooldowns.of("worse", "u2"), { seconds: 60, scope: {} });
      rules.removeCooldown({ word: "bad", userId: "u1" });
      cooldowns = rules.cooldownOf();
      assert.deepEqual(cooldowns.of("bad", "u1"), { seconds: 10, scope: { userId: "u1" } });
      // The seconds of a scope, 0 once removed
      assert.equal(cooldowns.seconds({}), 60);
      assert.equal(cooldowns.seconds({ word: "bad" }), 20);
      assert.equal(cooldowns.seconds({ word: "bad", userId: "u1" }), 0);
      assert.deepEqual(new WordRules(store, "g2").cooldownOf().of("bad", "u1"), { seconds: 0, scope: {} });
    });

    it("lists, changes and removes them, keeping the default", () => {
      rules.setCooldown(0, { word: "bad" });
      rules.setCooldown(5, { word: "bad" });
      rules.setCooldown(10, { userId: "u1" });
      assert.deepEqual(rules.cooldowns(), [
        { word: "bad", userId: undefined, seconds: 5 },
        { word: undefined, userId: "u1", seconds: 10 },
      ]);
      assert.equal(rules.removeCooldown({ word: "bad" }), true);
      assert.equal(rules.removeCooldown({ word: "bad" }), false);
      assert.equal(rules.cooldownOf().of("bad", "u2").seconds, 60);
      assert.equal(rules.cooldown, 60);
    });

    it("follows the word when it is renamed or removed", () => {
      rules.setCooldown(5, { word: "bad" });
      rules.setCooldown(7, { word: "worse", userId: "u1" });
      words.edit("bad", { word: "awful" });
      assert.equal(rules.cooldownOf().of("awful", "u1").seconds, 5);
      words.remove("worse");
      words.add("worse");
      assert.deepEqual(rules.cooldowns(), [{ word: "awful", userId: undefined, seconds: 5 }]);
    });
  });

  describe("chance of a reply", () => {
    let words: WordList;
    beforeEach(() => {
      words = new WordList(store, "g1");
      words.add("bad");
      words.add("worse");
    });

    it("answers 1% of the times until a chance is set, taking the highest of the said words", () => {
      assert.equal(rules.chanceOf(["bad"]), 1);
      rules.setChance("bad", 25);
      rules.setChance("worse", 40);
      assert.equal(rules.chanceOf(["bad"]), 25);
      assert.equal(rules.chanceOf(["bad", "worse"]), 40);
      assert.deepEqual(rules.chances(), [
        { word: "bad", percent: 25 },
        { word: "worse", percent: 40 },
      ]);
      assert.equal(new WordRules(store, "g2").chanceOf(["bad"]), 1);
      rules.setChance("bad", 100);
      assert.equal(rules.chanceOf(["bad"]), 100);
      assert.deepEqual(rules.chances(), [
        { word: "bad", percent: 100 },
        { word: "worse", percent: 40 },
      ]);
    });

    it("follows the word when it is renamed or removed", () => {
      rules.setChance("bad", 0);
      words.edit("bad", { word: "awful" });
      assert.equal(rules.chanceOf(["awful"]), 0);
      words.remove("awful");
      assert.deepEqual(rules.chances(), []);
    });
  });
});
