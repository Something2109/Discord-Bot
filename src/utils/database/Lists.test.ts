import assert from "node:assert/strict";
import { SqliteStore } from "./Store";
import { SentenceList, WordList } from "./Lists";

describe("Lists", () => {
  let store: SqliteStore;

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild("g1");
    store.addGuild("g2");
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
      words.count(["bad"], "u1");
      words.count(["bad"], "u1");
      words.count(["bad"], "u2");
      words.count(["worse"], "u2");
      words.count(["unknown"], "u1");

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
        { word: "bad", count: 3, anywhere: false, disguised: false, lookalike: false },
        { word: "worse", count: 1, anywhere: false, disguised: false, lookalike: false },
      ]);
    });

    it("ranks this week and this month apart from the total", () => {
      const words = new WordList(store, "g1");
      words.add("bad");
      words.add("worse");
      const now = new Date(2026, 11, 23);
      words.count(["bad"], "u1", new Date(2026, 10, 30));
      words.count(["bad", "bad"], "u1", new Date(2026, 11, 20));
      words.count(["bad"], "u1", new Date(2026, 11, 21));
      words.count(["bad", "bad", "worse"], "u2", now);

      assert.deepEqual(words.ranking("bad", undefined, "week", now), [
        { id: "u2", count: 2 },
        { id: "u1", count: 1 },
      ]);
      assert.deepEqual(words.ranking(undefined, undefined, "month", now), [
        { id: "u1", count: 3 },
        { id: "u2", count: 3 },
      ]);
      assert.deepEqual(words.ranking(undefined, "u1", "month", now), [{ word: "bad", count: 3 }]);
      assert.deepEqual(words.ranking("bad", undefined, "all", now)[0], { id: "u1", count: 4 });
    });

    it("moves the days with a renamed word, and removes them with it", () => {
      const words = new WordList(store, "g1");
      words.add("bad");
      words.count(["bad"], "u1");
      words.edit("bad", { word: "awful" });
      assert.deepEqual(words.ranking("awful", undefined, "week"), [{ id: "u1", count: 1 }]);
      words.remove("awful");
      words.add("awful");
      assert.deepEqual(words.ranking(undefined, undefined, "week"), []);
    });

    it("keeps the guilds apart", () => {
      new WordList(store, "g1").add("bad");
      assert.deepEqual(new WordList(store, "g2").wordList(), []);
      assert.deepEqual(new WordList(store, "g2").said("bad"), []);
    });

    it("removes the counts with the word and with the guild", () => {
      const words = new WordList(store, "g1");
      words.add("bad");
      words.count(["bad"], "u1");
      words.remove("bad");
      words.add("bad");
      assert.deepEqual(words.ranking("bad"), []);

      words.count(["bad"], "u1");
      store.removeGuild("g1");
      const rows = store.db.prepare("SELECT * FROM word_count").all();
      assert.equal(rows.length, 0);
    });

    it("saves the options, and edits them without losing counts or bindings", () => {
      const words = new WordList(store, "g1");
      const sentences = new SentenceList(store, "g1");
      words.add("vãi", { anywhere: true });
      words.count(["vãi"], "u1");
      sentences.add("Hey");
      sentences.bind(["vãi"], [sentences.all()[0].id]);
      assert.deepEqual(words.said("vãilồn"), ["vãi"]);

      assert.equal(words.edit("vãi", { word: "vãi", disguised: true, lookalike: true }), true);
      assert.equal(words.edit("vãi", { word: "vcl" }), true);
      assert.deepEqual(words.wordList(), [{ word: "vcl", count: 1, anywhere: true, disguised: true, lookalike: true }]);
      assert.deepEqual(sentences.all()[0].words, ["vcl"]);

      assert.equal(words.edit("vcl", { word: "vl", anywhere: false, disguised: undefined }), true);
      assert.deepEqual(words.wordList(), [{ word: "vl", count: 1, anywhere: false, disguised: true, lookalike: true }]);
      assert.equal(words.edit("gone", { anywhere: true }), false);
    });

    it("counts every match of a message, writing each word once", () => {
      const words = new WordList(store, "g1");
      words.add("a", { anywhere: true });
      words.add("bad");
      const writes = () => store.db.prepare("SELECT total_changes() AS n").get()!.n as number;
      const before = writes();
      words.count([...words.said("a".repeat(50)), "bad"], "u1");
      // The total and the day of each word
      assert.equal(writes() - before, 4);
      assert.deepEqual(words.ranking(undefined, "u1"), [{ word: "a", count: 50 }, { word: "bad", count: 1 }]);
    });

    it("refuses a blank word", () => {
      const words = new WordList(store, "g1");
      words.add("bad");
      for (const blank of ["", "  "]) {
        assert.equal(words.add(blank, { anywhere: true }), undefined);
        assert.equal(words.edit("bad", { word: blank }), false);
      }
      assert.deepEqual(words.wordList().map(({ word }) => word), ["bad"]);
    });

    it("ranks a word however it is typed", () => {
      const words = new WordList(store, "g1");
      words.add("vãi");
      words.count(["vãi"], "u1");
      assert.deepEqual(words.ranking("VÃI".normalize("NFD")), [{ id: "u1", count: 1 }]);
    });

    it("handles a word saved in another Unicode form", () => {
      const old = "vãi".normalize("NFD");
      store.db.prepare("INSERT INTO banned_word (guild_id, word) VALUES ('g1', ?)").run(old);
      const words = new WordList(store, "g1");
      assert.equal(words.add("vãi"), undefined);
      words.count(words.said("vãi"), "u1");
      assert.equal(words.wordList()[0].count, 1);
      assert.equal(words.edit("vãi", { anywhere: true }), true);
      assert.equal(words.remove("VÃI"), "VÃI");
      assert.deepEqual(words.wordList(), []);
    });
  });

  describe("SentenceList", () => {
    const text = (list: SentenceList) => list.all().map(({ sentence }) => sentence);

    it("returns undefined without replies", () => {
      assert.equal(new SentenceList(store, "g1").get(), undefined);
    });

    it("lists the replies of the guild in the order added, once each", () => {
      const sentences = new SentenceList(store, "g1");
      sentences.add("Second");
      sentences.add("First");
      assert.equal(sentences.add("First"), false);
      assert.equal(sentences.add("", "a.png"), true);
      assert.equal(sentences.add("", "b.png"), true);
      new SentenceList(store, "g2").add("Other guild");
      assert.deepEqual(text(sentences), ["Second", "First", "", ""]);
    });

    it("prefers the replies bound to a said word, else the unbound ones", () => {
      const words = new WordList(store, "g1");
      words.add("Bad");
      words.add("worse");
      const sentences = new SentenceList(store, "g1");
      sentences.add("Any");
      sentences.add("Only bad");
      const id = sentences.all()[1].id;
      assert.equal(sentences.bind(["bad", "worse"], [id]), 2);
      assert.equal(sentences.bind(["bad"], [id]), 0);
      assert.equal(sentences.get(["bad"])?.sentence, "Only bad");
      assert.equal(sentences.get(["other"])?.sentence, "Any");

      words.remove("BAD");
      assert.deepEqual(sentences.all()[1].words, ["worse"]);
      assert.equal(sentences.unbind(["worse"]), 1);
      assert.deepEqual(sentences.all()[1].words, []);
    });

    it("renames a word with its counts and bindings", () => {
      const words = new WordList(store, "g1");
      words.add("old");
      words.add("taken");
      words.count(["old"], "u1");
      const sentences = new SentenceList(store, "g1");
      sentences.add("Hey");
      sentences.bind(["old"], [sentences.all()[0].id]);
      assert.equal(words.edit("old", { word: "taken" }), false);
      assert.equal(words.edit("gone", { word: "new" }), false);
      assert.equal(words.edit("Old", { word: "New" }), true);
      assert.deepEqual(words.ranking(undefined, "u1"), [{ word: "new", count: 1 }]);
      assert.deepEqual(sentences.all()[0].words, ["new"]);
    });

    it("edits and removes a reply by id, only in its guild", () => {
      const sentences = new SentenceList(store, "g1");
      sentences.add("One");
      sentences.add("Two");
      const [one] = sentences.all();
      assert.equal(sentences.edit(one.id, { sentence: "Two", image: "" }), false);
      assert.equal(sentences.edit(one.id, { sentence: "First", image: "a.png" }), true);
      assert.deepEqual(text(sentences), ["First", "Two"]);
      assert.equal(new SentenceList(store, "g2").remove(one.id), false);
      assert.equal(sentences.remove(one.id), true);
      assert.deepEqual(text(sentences), ["Two"]);
    });
  });
});
