import assert from "node:assert/strict";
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
});
