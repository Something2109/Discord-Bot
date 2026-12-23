import assert from "node:assert/strict";
import { WordList } from "./Lists";
import { ReplyChances } from "./ReplyChances";
import { SqliteStore } from "./Store";

describe("ReplyChances", () => {
  let store: SqliteStore;
  let words: WordList;
  let chances: ReplyChances;

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild("g1");
    store.addGuild("g2");
    words = new WordList(store, "g1");
    chances = new ReplyChances(store, "g1");
    words.add("bad");
    words.add("worse");
  });
  afterEach(() => store.db.close());

  it("answers 1% of the times until the chance of the server is set", () => {
    assert.equal(chances.server, 1);
    assert.equal(chances.of(["bad"], "u1"), 1);
    chances.set(40);
    assert.equal(chances.server, 40);
    assert.equal(chances.of(["bad"], "u1"), 40);
    assert.equal(new ReplyChances(store, "g2").of(["bad"], "u1"), 1);
  });

  it("takes the closest one: user and word, then user, then word, then the server", () => {
    chances.set(10, { userId: "u1" });
    chances.set(20, { word: "bad" });
    chances.set(30, { word: "bad", userId: "u1" });
    assert.equal(chances.of(["bad"], "u1"), 30);
    assert.equal(chances.of(["bad"], "u2"), 20);
    assert.equal(chances.of(["worse"], "u1"), 10);
    assert.equal(chances.of(["worse"], "u2"), 1);
    chances.remove({ word: "bad", userId: "u1" });
    assert.equal(chances.of(["bad"], "u1"), 10);
  });

  it("takes the highest of the said words", () => {
    chances.set(0);
    chances.set(25, { word: "bad" });
    assert.equal(chances.of(["bad", "worse"], "u1"), 25);
    assert.equal(chances.of(["worse", "worse"], "u1"), 0);
  });

  it("lists, changes and removes them, keeping the server", () => {
    chances.set(50);
    chances.set(5, { word: "bad" });
    chances.set(100, { word: "bad" });
    chances.set(7, { userId: "u1" });
    assert.deepEqual(chances.all(), [
      { word: "bad", userId: undefined, percent: 100 },
      { word: undefined, userId: "u1", percent: 7 },
    ]);
    assert.equal(chances.remove({ word: "bad" }), true);
    assert.equal(chances.remove({ word: "bad" }), false);
    assert.equal(chances.remove({}), false);
    assert.equal(chances.server, 50);
  });

  it("follows the word when it is renamed or removed", () => {
    chances.set(0, { word: "bad" });
    chances.set(3, { word: "worse", userId: "u1" });
    words.edit("bad", { word: "awful" });
    assert.equal(chances.of(["awful"], "u2"), 0);
    words.remove("worse");
    words.add("worse");
    assert.deepEqual(chances.all(), [{ word: "awful", userId: undefined, percent: 0 }]);
  });
});
