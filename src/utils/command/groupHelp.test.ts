import assert from "node:assert/strict";
import path from "node:path";
import { AnyCommand, Reply, Surface, isGroup } from "./Command";
import { among, commandsOf, readLanguage } from "./groupHelp";
import { CommandRegistry } from "./Registry";

const SURFACES: Surface[] = ["discord", "cli", "web"];

describe("help of the groups", () => {
  before(() => {
    CommandRegistry.use(path.join(__dirname, "..", "..", "commands"));
    CommandRegistry.initiate();
  });

  /** The groups with a help command, and their help. */
  const helps = () =>
    CommandRegistry.list("cli").flatMap((entry) => {
      if (!isGroup(entry)) return [];
      const help = entry.commands.find(({ name }) => name === "help");
      return help ? [{ group: entry.name, help }] : [];
    });

  const run = async (help: AnyCommand, options: object, source: Surface = "cli") =>
    (await help.run({ source, options } as never)) as Reply | string;

  it("is given to the groups that need it", () => {
    assert.deepEqual(helps().map(({ group }) => group).sort(), [
      "mc-server",
      "mc-version",
      "mc-whitelist",
      "music",
      "word-ranking",
      "world",
    ]);
  });

  it("explains every command of a group in one of its topics", async () => {
    for (const { group, help } of helps()) {
      const topicOption = help.options!.find(({ name }) => name === "topic");
      for (const surface of SURFACES) {
        const commands = commandsOf(group, surface);
        if (!topicOption) continue;
        const topics = (await topicOption.autocomplete!({ source: surface, typed: "", given: {} })).map(
          ({ value }) => String(value)
        );
        for (const command of commands) {
          const pages = await Promise.all(topics.map((topic) => run(help, { topic }, surface)));
          const shown = pages.some(
            (page) => typeof page !== "string" && page.description!.includes(`/${group} ${command.name}`)
          );
          assert.ok(shown, `/${group} ${command.name} is in no topic on ${surface}`);
        }
      }
    }
  });

  it("fits Discord in both languages", async () => {
    for (const { group, help } of helps()) {
      const topicOption = help.options!.find(({ name }) => name === "topic");
      const choices = topicOption ? await topicOption.autocomplete!({ source: "discord", typed: "", given: {} }) : [];
      for (const { name } of choices) assert.ok(name.length <= 100, `${group}: the choice ${name} is too long`);
      for (const language of ["vi", "en"]) {
        for (const topic of [undefined, ...choices.map(({ value }) => String(value))]) {
          const page = await run(help, { topic, language }, "discord");
          assert.ok(typeof page !== "string", `${group} ${topic} ${language}: ${page}`);
          assert.ok(page.description!.length < 4000, `${group} ${topic} ${language} is too long`);
        }
      }
    }
  });

  it("lists every command on the one page of a group without topics", async () => {
    const help = helps().find(({ group }) => group === "mc-whitelist")!.help;
    const page = (await run(help, { language: "en" })) as Reply;
    for (const command of commandsOf("mc-whitelist", "cli")) {
      assert.ok(page.description!.includes(`/mc-whitelist ${command.name}`), command.name);
    }
    assert.ok(!page.description!.includes("/mc-whitelist help"));
  });

  it("refuses an unknown topic or language", async () => {
    const help = helps().find(({ group }) => group === "music")!.help;
    assert.match((await run(help, { topic: "nope" })) as string, /^Không có chủ đề nope\. Các chủ đề: /);
    assert.equal(readLanguage("fr"), "The language must be vi or en.");
    assert.ok(among({ name: "playlist save" } as AnyCommand, ["playlist"]));
    assert.ok(!among({ name: "playlists" } as AnyCommand, ["playlist"]));
  });
});
