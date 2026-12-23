import assert from "node:assert/strict";
import path from "node:path";
import { readOptions, tokenize } from "../../utils/command/Cli";
import type { Reply } from "../../utils/command/Command";
import { CommandRegistry } from "../../utils/command/Registry";
import help from "./help";
import { WORD_RANKING_HELP } from "./_helpTexts";

describe("word ranking help", () => {
  const run = async (line: string) => {
    const options = readOptions(help.options, tokenize(line));
    if (typeof options === "string") return options;
    return (await help.run({ source: "cli", options } as never)) as Reply | string;
  };

  before(() => {
    CommandRegistry.use(path.join(__dirname, ".."));
    CommandRegistry.initiate();
  });

  it("explains how a message is handled, then lists the topics", async () => {
    const vi = (await run("")) as Reply;
    assert.match(vi.description!, /1\. \*\*Tìm từ\*\*/);
    assert.match(vi.description!, /`cooldown`/);
    const en = (await run('"" en')) as Reply;
    assert.match(en.description!, /1\. \*\*Find the words\*\*/);
  });

  it("explains every topic, with its commands read from the code", async () => {
    for (const topic of Object.keys(WORD_RANKING_HELP.topics!)) {
      for (const language of ["vi", "en"]) {
        const reply = (await run(`${topic} ${language}`)) as Reply;
        assert.ok(reply.description!.length < 4000, `${topic} ${language} is too long`);
      }
    }
    const cooldown = (await run("cooldown")) as Reply;
    assert.match(cooldown.description!, /`\/word-ranking cooldown set <seconds> \[word\] \[user\]`/);
    assert.match(cooldown.description!, /user \+ từ > user > từ > server/);
    const check = (await run("check en")) as Reply;
    assert.match(check.description!, /`\/word-ranking check <text> \[user\] \[language\]`/);
  });

  it("refuses an unknown topic or language", async () => {
    assert.match((await run("nope")) as string, /^Không có chủ đề nope\. Các chủ đề: word, /);
    assert.match((await run("nope en")) as string, /^There is no topic nope\. The topics: word, /);
    assert.equal(await run('"" fr'), "The language must be vi or en.");
  });
});
