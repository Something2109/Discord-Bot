import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readOptions, tokenize } from "../../utils/command/Cli";
import type { AnyCommand, OptionValues, Reply } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { readBinding, suggestWords } from "./_group";
import boundList from "./bound/list";
import add from "./word/add";
import edit from "./word/edit";
import list from "./word/list";

describe("word commands", () => {
  let folder: string;

  const context = (options: OptionValues = {}) => ({ source: "cli", guildId: "g1", options }) as never;
  const run = (command: AnyCommand, line: string) => {
    const options = readOptions(command.options, tokenize(line));
    return typeof options === "string" ? options : command.run(context(options));
  };

  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "words-"));
    Database.use(folder);
    Database.add("g1");
  });
  after(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("adds, edits and lists the words with their options", async () => {
    assert.equal(await run(add, "vãi true"), "Added the word vãi to the tracking list.");
    assert.equal(await run(add, '"đồ ngu"'), "Added the word đồ ngu to the tracking list.");
    assert.equal(await run(edit, "vãi"), "Give a new word, anywhere, disguised or lookalike.");
    assert.equal(await run(edit, "vãi vãi false true true"), "Changed the word vãi.");
    assert.equal(await run(edit, "vãi vcl"), "Changed the word vãi to vcl.");
    assert.equal(await run(edit, "gone new"), "The word is not tracked, or the new one already is.");

    // Discord can leave out the new word
    assert.equal(await edit.run(context({ word: "vcl", anywhere: true })), "Changed the word vcl.");
    const { fields } = (await list.run(context())) as Reply;
    assert.deepEqual(fields?.map(({ value }) => value).sort(), ["vcl (anywhere, disguised, lookalike)", "đồ ngu"]);
  });

  it("refuses a phrase without quotes", () => {
    assert.equal(run(add, "đồ khùng"), "The option <anywhere> must be true or false");
    assert.equal(Database.get("g1")!.words.find("đồ"), undefined);
  });

  it("shows how a word is matched in its suggestion, searching only the word", () => {
    const suggest = (typed: string) => suggestWords({ source: "discord", guildId: "g1", typed, given: {} });
    assert.deepEqual(suggest("vc"), [{ name: "vcl (anywhere, disguised, lookalike)", value: "vcl" }]);
    assert.deepEqual(suggest("anywhere"), []);
  });

  it("refuses a blank word, saying why", () => {
    assert.equal(run(add, '" " true'), "The word cannot be blank.");
    assert.equal(run(edit, 'vcl " "'), "The word cannot be blank.");
  });

  it("finds a word typed in another Unicode form", async () => {
    const typed = "đồ ngu".normalize("NFD");
    assert.deepEqual(suggestWords({ source: "cli", guildId: "g1", typed, given: {} }), [
      { name: "đồ ngu", value: "đồ ngu" },
    ]);
    const shown = JSON.stringify(await boundList.run(context({ word: typed })));
    assert.ok(shown.includes("đồ ngu"), shown);
  });

  it("binds the words as they are saved, however they are typed", () => {
    const typed = `VCL, ${"đồ ngu".normalize("NFD")}`;
    assert.deepEqual(readBinding(context(), typed), { words: ["vcl", "đồ ngu"] });
    assert.equal(readBinding(context(), "vcl, gone"), "Not in the tracking list: gone");
  });
});
