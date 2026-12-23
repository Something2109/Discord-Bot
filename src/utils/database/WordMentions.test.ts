import assert from "node:assert/strict";
import { WordList } from "./Lists";
import { SqliteStore } from "./Store";
import { WordMentions } from "./WordMentions";

describe("WordMentions", () => {
  let store: SqliteStore;
  let words: WordList;
  let mentions: WordMentions;

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild("g1");
    store.addGuild("g2");
    words = new WordList(store, "g1");
    mentions = new WordMentions(store, "g1");
    words.add("bad");
    words.add("awful");
  });
  afterEach(() => store.db.close());

  it("tags each user of a word once, only in its guild", () => {
    assert.equal(mentions.add("bad", "u1"), true);
    assert.equal(mentions.add("bad", "u1"), false);
    assert.equal(mentions.add("bad", "u2"), true);
    assert.deepEqual(mentions.all(), [
      { word: "bad", userId: "u1" },
      { word: "bad", userId: "u2" },
    ]);
    assert.deepEqual(new WordMentions(store, "g2").all(), []);
  });

  it("gives the users of the said words, each once", () => {
    mentions.add("bad", "u1");
    mentions.add("awful", "u1");
    mentions.add("awful", "u2");
    assert.deepEqual(mentions.of(["bad", "awful", "bad"]), ["u1", "u2"]);
    assert.deepEqual(mentions.of(["other"]), []);
  });

  it("removes a user from a word", () => {
    mentions.add("bad", "u1");
    assert.equal(mentions.remove("bad", "u1"), true);
    assert.equal(mentions.remove("bad", "u1"), false);
    assert.deepEqual(mentions.all(), []);
  });

  it("follows the word when it is renamed or removed", () => {
    mentions.add("bad", "u1");
    mentions.add("awful", "u2");
    assert.equal(words.edit("bad", { word: "worse" }), true);
    assert.deepEqual(mentions.of(["worse"]), ["u1"]);
    words.remove("awful");
    assert.deepEqual(mentions.all(), [{ word: "worse", userId: "u1" }]);
  });
});
