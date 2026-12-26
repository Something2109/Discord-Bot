import { answer, box, button, clear, click, drawIn, fakeBot, field, fill, text } from "../../testing";
import assert from "node:assert/strict";
import { MemoryRouter, Route, Routes } from "react-router";
import type { ReplyInfo, TrackedWord, WordsInfo } from "../../../../src/utils/web/types";
import type { Panel } from "../../api/panelContext";
import { Words } from "./Words";

const word = (name: string, change: Partial<TrackedWord> = {}): TrackedWord => ({
  word: name,
  count: 0,
  anywhere: false,
  disguised: false,
  lookalike: false,
  ...change,
});
const reply = (id: number, sentence: string, change: Partial<ReplyInfo> = {}): ReplyInfo => ({
  id,
  sentence,
  image: "",
  words: [],
  ...change,
});
const words = (change: Partial<WordsInfo> = {}): WordsInfo => ({
  words: [word("bad"), word("ugly")],
  replies: [reply(31, "Stop"), reply(32, "Calm down", { words: ["bad"] })],
  rankings: { all: [], week: [], month: [] },
  cooldown: 0,
  exempt: [],
  exemptable: [],
  ...change,
});

describe("Words", () => {
  afterEach(clear);

  const open = (tab: string, data?: WordsInfo, panel: Partial<Panel> = {}, images: string[] = []) =>
    drawIn(
      panel,
      <MemoryRouter initialEntries={[`/discord/words/${tab}`]}>
        <Routes>
          <Route path="/discord/words/:tab" element={<Words data={data} images={images} />} />
        </Routes>
      </MemoryRouter>
    );
  const go = (tab: string) =>
    click([...document.querySelectorAll<HTMLElement>("nav a")].find((item) => item.textContent === tab)!);

  it("asks for a server, and opens the ranking at an unknown address", async () => {
    await open("ranking");
    assert.match(text(), /Choose a server/);
    await clear();
    await open("nothing", words());
    assert.match(text(), /Nobody said a tracked word/);
  });

  it("ranks the users of the chosen period", async () => {
    const user = (name: string, count: number) => ({ id: name, name, count });
    const rankings = { all: [user("Ann", 9), user("Bo", 5)], week: [user("Bo", 2)], month: [] };
    await open("ranking", words({ rankings }));
    const rows = () => [...document.querySelectorAll("tbody tr")].map((item) => item.textContent);
    assert.deepEqual(rows(), ["1Ann9", "2Bo5"]);
    await click(button("This week"));
    assert.deepEqual(rows(), ["1Bo2"]);
    await click(button("This month"));
    assert.match(text(), /Nobody said a tracked word/);
  });

  describe("words", () => {
    it("adds a word with its matches, then empties the form", async () => {
      const { sent, run } = fakeBot("Added worse");
      await open("words", words(), { run });
      await click(button("Add word"));
      assert.deepEqual(sent, [], "nothing is typed");
      await fill(field("New word"), " worse ");
      await click(box("Match disguised"));
      await click(button("Add word"));
      assert.deepEqual(sent, [["word-ranking word add", "worse", "false", "true", "false"]]);
      assert.equal(field("New word").value, "");
      assert.equal(box("Match disguised").checked, false);
      assert.match(text(), /Added worse/);
    });

    it("changes one match, keeping the others", async () => {
      const { sent, run } = fakeBot();
      await open("words", words({ words: [word("bad", { anywhere: true })] }), { run });
      await click(box("Lookalike"));
      await click(box("Anywhere"));
      assert.deepEqual(sent, [
        ["word-ranking word edit", "bad", "bad", "true", "false", "true"],
        ["word-ranking word edit", "bad", "bad", "false", "false", "false"],
      ]);
    });

    it("renames a word only to another one", async () => {
      const { sent, run } = fakeBot();
      await open("words", words({ words: [word("bad")] }), { run });
      for (const typed of [null, " ", "bad", " worse "]) {
        globalThis.prompt = () => typed;
        await click(button("Rename"));
      }
      assert.deepEqual(sent, [["word-ranking word edit", "bad", "worse"]]);
    });

    it("deletes a word only after a yes", async () => {
      const { sent, run } = fakeBot();
      await open("words", words({ words: [word("bad")] }), { run });
      const asked = answer(false);
      await click(button("Delete"));
      assert.deepEqual(asked, ["Delete bad and its counts?"]);
      assert.deepEqual(sent, []);
      answer(true);
      await click(button("Delete"));
      assert.deepEqual(sent, [["word-ranking word remove", "bad"]]);
    });

    it("says when there is no word, and why a command failed", async () => {
      const { run } = fakeBot(new Error("The bot is stopping"));
      await open("words", words({ words: [] }), { run });
      assert.match(text(), /No tracked word/);
      await fill(field("New word"), "bad");
      await click(box("Match disguised"));
      await click(button("Add word"));
      assert.match(text(), /word-ranking word add: The bot is stopping/);
      assert.equal(field("New word").value, "bad", "what is typed can be sent again");
      assert.equal(box("Match disguised").checked, true);
    });
  });

  describe("replies", () => {
    const image = async () => new Blob(["x"]);

    it("adds a reply of a text and an image", async () => {
      const { sent, run } = fakeBot();
      await open("replies", words({ replies: [] }), { run }, ["words-cat.png"]);
      assert.match(text(), /No reply, the default one is used/);
      await fill(field("New reply text"), " Hey ");
      await fill(field<HTMLSelectElement>("Image"), "words-cat.png");
      await click(button("Add reply"));
      assert.deepEqual(sent, [["word-ranking reply add", "Hey", "words-cat.png"]]);
      assert.equal(field("New reply text").value, "");
      assert.equal(field<HTMLSelectElement>("Image").value, "");
    });

    it("sends the number a reply has in the whole list, also after a search", async () => {
      const { sent, run } = fakeBot();
      await open("replies", words(), { run });
      await fill(field("Search the replies"), "calm");
      assert.equal(button("Save").disabled, true);
      await fill(field("Text of reply 2"), "Relax");
      await click(button("Save"));
      const asked = answer(true);
      await click(button("Delete"));
      assert.deepEqual(asked, ["Delete reply 2?"]);
      assert.deepEqual(sent, [
        ["word-ranking reply edit", "2", "Relax", "none"],
        ["word-ranking reply remove", "2"],
      ]);
    });

    it("takes the text away from a reply with an image", async () => {
      const { sent, run } = fakeBot();
      const replies = [reply(31, "Stop", { image: "words-dog.png" })];
      await open("replies", words({ replies }), { run, image }, ["words-dog.png"]);
      await fill(field("Text of reply 1"), "");
      await click(button("Save"));
      assert.deepEqual(sent, [["word-ranking reply edit", "1", "none", "words-dog.png"]]);
    });

    it("keeps what is typed when the state loads again", async () => {
      await open("replies", words());
      await fill(field("Text of reply 1"), "Half a sent");
      await open("replies", words());
      assert.equal(field("Text of reply 1").value, "Half a sent");
    });
  });

  describe("binding", () => {
    it("binds the words and the replies ticked in both tabs", async () => {
      const { sent, run } = fakeBot("Bound");
      await open("words", words(), { run });
      await click(field("Tick bad"));
      await click(field("Tick ugly"));
      await go("Replies");
      await click(field("Tick reply 2"));
      await click(button("Binding · 2 words · 1 reply"));
      assert.equal(document.querySelector("dialog")!.open, true);
      await click(button("Untick ugly"));
      const asked = answer(false);
      await click(button("Bind"));
      assert.deepEqual(asked, [], "only unbinding every reply asks");
      assert.deepEqual(sent, [["word-ranking bound add", "bad", "2"]]);
      assert.match(document.querySelector("dialog")!.textContent!, /Bound/);
      await click(button("Close"));
      assert.equal(document.querySelector("dialog")!.open, false);
    });

    it("follows a ticked reply whose number changed, and forgets one that is gone", async () => {
      const { sent, run } = fakeBot();
      await open("replies", words(), { run });
      await click(field("Tick reply 1"));
      await click(field("Tick reply 2"));
      await open("replies", words({ replies: [reply(32, "Calm down")] }), { run });
      await go("Words");
      await click(field("Tick bad"));
      await click(button("Binding · 1 word · 1 reply"));
      await click(button("Bind"));
      assert.deepEqual(sent, [["word-ranking bound add", "bad", "1"]]);
    });

    it("needs both to bind, and a yes to unbind every reply of a word", async () => {
      const { sent, run } = fakeBot();
      await open("words", words(), { run });
      await click(button("Binding · 0 words · 0 replies"));
      await click(button("Unbind"));
      assert.match(text(), /Tick the words and the replies first/);
      await click(field("Tick bad"));
      await click(button("Bind"));
      assert.deepEqual(sent, []);
      const asked = answer(false);
      await click(button("Unbind"));
      assert.deepEqual(asked, ["Unbind every reply from bad?"]);
      assert.deepEqual(sent, []);
      answer(true);
      await click(button("Unbind"));
      assert.deepEqual(sent, [["word-ranking bound remove", "bad", ""]]);
    });
  });

  describe("limits", () => {
    const general = { kind: "channel", id: "c1", name: "#general" } as const;
    const mod = { kind: "role", id: "r1", name: "@Mod" } as const;

    it("shows and saves the cooldown", async () => {
      const { sent, run } = fakeBot();
      await open("limits", words(), { run });
      assert.match(text(), /Off: every time counts/);
      await click(button("Save"));
      assert.deepEqual(sent, [], "no number is typed");
      await fill(field("Cooldown in seconds"), "30");
      await click(button("Save"));
      assert.deepEqual(sent, [["word-ranking cooldown set", "30"]]);
      await open("limits", words({ cooldown: 30 }), { run });
      assert.match(text(), /silent for 30 seconds/);
    });

    it("stops counting a channel, and counts a deleted role again after a yes", async () => {
      const { sent, run } = fakeBot();
      await open("limits", words({ exempt: [{ ...mod, deleted: true }], exemptable: [general] }), { run });
      assert.match(text(), /@Mod \(deleted from the server\)Role/);
      await fill(field<HTMLSelectElement>("Channel or role not to count"), "c1");
      await click(button("Stop counting"));
      const asked = answer(true);
      await click(button("Count again"));
      assert.deepEqual(asked, ["Count @Mod again?"]);
      assert.deepEqual(sent, [["word-ranking exempt add", "c1"], ["word-ranking exempt remove", "r1"]]);
    });
  });
});
