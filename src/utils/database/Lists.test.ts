import assert from "node:assert/strict";
import { SqliteStore } from "./Store";
import { SentenceList, WordList, buildBannedRegex } from "./Lists";

describe("Lists", () => {
  let store: SqliteStore;

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild("g1");
    store.addGuild("g2");
  });

  describe("buildBannedRegex", () => {
    const said = (words: string[], text: string) =>
      [...text.matchAll(buildBannedRegex(words))].map((match) => match[1]);

    it("finds the whole banned words only", () => {
      assert.deepEqual(said(["bad"], "bad, not badge. so bad"), ["bad", "bad"]);
    });

    it("finds the words written with symbols around them", () => {
      assert.deepEqual(said(["bad"], '"bad" (bad) *bad*'), ["bad", "bad", "bad"]);
    });

    it("finds the words with letters outside ASCII", () => {
      assert.deepEqual(said(["đm"], "đm thật, không phải đmx"), ["đm"]);
      assert.deepEqual(said(["vãi"], "vãi. vãilồn"), ["vãi"]);
    });

    it("ignores the case", () => {
      assert.deepEqual(said(["bad"], "BAD Bad"), ["BAD", "Bad"]);
    });

    it("escapes the regex characters of the words", () => {
      assert.deepEqual(said(["c++"], "i like c++ a lot"), ["c++"]);
      assert.deepEqual(said(["a.b"], "axb"), []);
    });

    it("matches nothing without words", () => {
      assert.deepEqual(said([], "anything"), []);
    });
  });

  describe("WordList", () => {
    it("adds, removes and refuses duplicates", () => {
      const words = new WordList(store, "g1");
      assert.equal(words.add("bad"), "bad");
      assert.equal(words.add("bad"), undefined);
      assert.equal(words.remove("bad"), "bad");
      assert.equal(words.remove("bad"), undefined);
    });

    it("counts only the banned words, per user", () => {
      const words = new WordList(store, "g1");
      words.add("bad");
      words.add("worse");
      words.count("bad", "u1");
      words.count("bad", "u1");
      words.count("bad", "u2");
      words.count("worse", "u2");
      words.count("unknown", "u1");

      // Both said 2 banned words, in no fixed order
      assert.deepEqual(
        words.ranking().sort((a, b) => String(a.id).localeCompare(String(b.id))),
        [
          { id: "u1", count: 2 },
          { id: "u2", count: 2 },
        ]
      );
      assert.deepEqual(words.ranking("bad"), [
        { id: "u1", count: 2 },
        { id: "u2", count: 1 },
      ]);
      assert.deepEqual(words.ranking(undefined, "u2"), [
        { word: "bad", count: 1 },
        { word: "worse", count: 1 },
      ]);
      assert.deepEqual(words.wordList(), [
        { word: "bad", count: 3 },
        { word: "worse", count: 1 },
      ]);
    });

    it("keeps the guilds apart", () => {
      new WordList(store, "g1").add("bad");
      assert.deepEqual(new WordList(store, "g2").wordList(), []);
      assert.ok(!"bad".match(new WordList(store, "g2").bannedWords));
    });

    it("removes the counts with the word and with the guild", () => {
      const words = new WordList(store, "g1");
      words.add("bad");
      words.count("bad", "u1");
      words.remove("bad");
      words.add("bad");
      assert.deepEqual(words.ranking("bad"), []);

      words.count("bad", "u1");
      store.removeGuild("g1");
      const rows = store.db.prepare("SELECT * FROM word_count").all();
      assert.equal(rows.length, 0);
    });
  });

  describe("SentenceList", () => {
    it("returns undefined without sentences", () => {
      assert.equal(new SentenceList(store, "g1").get(), undefined);
    });

    it("lists the sentences of the guild in the order added", () => {
      const sentences = new SentenceList(store, "g1");
      sentences.add("Second");
      sentences.add("First");
      new SentenceList(store, "g2").add("Other guild");
      assert.deepEqual(
        sentences.all().map(({ sentence }) => sentence),
        ["Second", "First"]
      );
    });

    it("prefers the sentences bound to a said word, else the unbound ones", () => {
      const words = new WordList(store, "g1");
      words.add("Bad");
      words.add("worse");
      const sentences = new SentenceList(store, "g1");
      sentences.add("Any");
      sentences.add("Only bad");
      assert.equal(sentences.bind(["bad", "worse"], ["Only bad"]), 2);
      assert.equal(sentences.bind(["bad"], ["Only bad"]), 0);
      assert.equal(sentences.get(["bad"]), "Only bad");
      assert.equal(sentences.get(["other"]), "Any");

      words.remove("BAD");
      assert.deepEqual(sentences.all()[1], { sentence: "Only bad", words: ["worse"] });
      assert.equal(sentences.unbind(["worse"]), 1);
      assert.deepEqual(sentences.all()[1].words, []);
    });

    it("renames a word with its counts and bindings", () => {
      const words = new WordList(store, "g1");
      words.add("old");
      words.add("taken");
      words.count("old", "u1");
      const sentences = new SentenceList(store, "g1");
      sentences.add("Hey");
      sentences.bind(["old"], ["Hey"]);
      assert.equal(words.rename("old", "taken"), false);
      assert.equal(words.rename("gone", "new"), false);
      assert.equal(words.rename("Old", "New"), true);
      assert.deepEqual(words.ranking(undefined, "u1"), [{ word: "new", count: 1 }]);
      assert.deepEqual(sentences.all(), [{ sentence: "Hey", words: ["new"] }]);
    });

    it("edits a sentence in place with its bindings, unless it becomes another one", () => {
      new WordList(store, "g1").add("bad");
      const sentences = new SentenceList(store, "g1");
      sentences.add("One");
      sentences.add("Two");
      sentences.bind(["bad"], ["One"]);
      assert.equal(sentences.edit("One", "Two"), false);
      assert.equal(sentences.edit("One", "First"), true);
      assert.deepEqual(sentences.all(), [
        { sentence: "First", words: ["bad"] },
        { sentence: "Two", words: [] },
      ]);
    });

    it("returns one of the sentences of the guild", () => {
      const sentences = new SentenceList(store, "g1");
      sentences.add("Stop it");
      sentences.add("Language!");
      assert.equal(sentences.add("Stop it"), undefined);
      new SentenceList(store, "g2").add("Other guild");

      for (let i = 0; i < 10; i++) {
        assert.ok(["Stop it", "Language!"].includes(sentences.get()!));
      }
      assert.equal(sentences.remove("Stop it"), "Stop it");
      assert.equal(sentences.get(), "Language!");
    });
  });
});
