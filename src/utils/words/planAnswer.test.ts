import assert from "node:assert/strict";
import { GuildData } from "../database/GuildData";
import { SqliteStore } from "../database/Store";
import { planAnswer } from "./planAnswer";

describe("planAnswer", () => {
  let store: SqliteStore;
  let data: GuildData;

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild("g1");
    data = new GuildData("g1", store);
    data.words.add("bad");
    data.words.add("hieu");
  });
  afterEach(() => store.db.close());

  it("tags the author with a message for any word, or the default one", () => {
    assert.deepEqual(planAnswer(data, ["bad"], "u1"), {
      replies: [],
      fallback: "Stop saying the banned word",
      tagged: ["u1"],
      author: true,
    });
    data.sentences.add("Hush");
    assert.deepEqual(
      planAnswer(data, ["bad"], "u1").replies.map(({ sentence }) => sentence),
      ["Hush"]
    );
  });

  it("tags the users of a word, only with its own messages", () => {
    data.sentences.add("Hush");
    data.mentions.add("hieu", "u7");
    const tagOnly = { replies: [], fallback: undefined, tagged: ["u7"], author: false };
    assert.deepEqual(planAnswer(data, ["hieu"], "u1"), tagOnly);
    data.sentences.add("Hi");
    const hi = data.sentences.all().find(({ sentence }) => sentence === "Hi")!;
    data.sentences.bind(["hieu"], [hi.id]);
    assert.deepEqual(planAnswer(data, ["hieu", "bad"], "u1").replies.map(({ sentence }) => sentence), ["Hi"]);
  });
});
