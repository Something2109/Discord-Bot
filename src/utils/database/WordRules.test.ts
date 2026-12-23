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

    it("takes the closest one: word and user, then word, then user, then the default", () => {
      rules.setCooldown(10, { userId: "u1" });
      rules.setCooldown(20, { word: "bad" });
      rules.setCooldown(30, { word: "bad", userId: "u1" });
      const of = rules.cooldownOf();
      assert.equal(of("bad", "u1"), 30);
      assert.equal(of("bad", "u2"), 20);
      assert.equal(of("worse", "u1"), 10);
      assert.equal(of("worse", "u2"), 60);
      assert.equal(new WordRules(store, "g2").cooldownOf()("bad", "u1"), 0);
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
      assert.equal(rules.cooldownOf()("bad", "u2"), 60);
      assert.equal(rules.cooldown, 60);
    });

    it("follows the word when it is renamed or removed", () => {
      rules.setCooldown(5, { word: "bad" });
      rules.setCooldown(7, { word: "worse", userId: "u1" });
      words.edit("bad", { word: "awful" });
      assert.equal(rules.cooldownOf()("awful", "u1"), 5);
      words.remove("worse");
      words.add("worse");
      assert.deepEqual(rules.cooldowns(), [{ word: "awful", userId: undefined, seconds: 5 }]);
    });
  });
});
