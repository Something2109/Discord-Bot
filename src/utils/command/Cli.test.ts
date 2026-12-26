import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Collection } from "discord.js";
import {
  CliContext,
  completeCli,
  help,
  readOptions,
  runCliCommand,
  runLine,
  tokenize,
  usage,
} from "./Cli";
import { CommandRegistry } from "./Registry";

describe("Cli", () => {
  describe("tokenize", () => {
    it("splits on spaces and keeps the quoted parts together", () => {
      assert.deepEqual(tokenize(`world rename w1 "Season 2" 'it''s'`), [
        "world",
        "rename",
        "w1",
        "Season 2",
        "it",
        "s",
      ]);
      assert.deepEqual(tokenize("  spaced   out  "), ["spaced", "out"]);
      assert.deepEqual(tokenize('empty ""'), ["empty", ""]);
    });
  });

  describe("readOptions", () => {
    it("reads the options in order and converts their type", () => {
      assert.deepEqual(
        readOptions(
          [
            { name: "position", description: "", type: "integer" },
            { name: "loud", description: "", type: "boolean" },
            { name: "who", description: "", type: "user" },
          ],
          ["3", "yes", "<@123>"]
        ),
        { position: 3, loud: true, who: "123" }
      );
    });

    it("gives the words left to the last string option", () => {
      assert.deepEqual(
        readOptions(
          [
            { name: "world", description: "" },
            { name: "name", description: "" },
          ],
          ["w1", "Survival", "Season", "2"]
        ),
        { world: "w1", name: "Survival Season 2" }
      );
    });

    it("explains a missing or invalid option", () => {
      const position = [
        { name: "position", description: "", type: "integer" as const, required: true },
      ];
      assert.equal(readOptions(position, []), "Missing the option <position>");
      assert.equal(
        readOptions(position, ["1.5"]),
        "The option <position> must be an integer"
      );
      assert.equal(
        readOptions([{ name: "n", description: "", type: "number" }], ["x"]),
        "The option <n> must be a number"
      );
      assert.equal(
        readOptions([{ name: "b", description: "", type: "boolean" }], ["maybe"]),
        "The option <b> must be true or false"
      );
    });

    it("leaves an attached file to Discord, the words left going to the option before it", () => {
      const options = [
        { name: "url", description: "The link" },
        { name: "file", description: "The file", type: "attachment" as const },
      ];
      assert.deepEqual(readOptions(options, ["never", "gonna", "give"]), { url: "never gonna give" });

      const command = { name: "add", description: "Add", options, run: () => "" };
      assert.equal(usage(command), "add [url]");
      assert.equal(help(command), "add [url]: Add\n\turl: The link");
    });

    it("leaves out the optional options not given", () => {
      assert.deepEqual(
        readOptions([{ name: "number", description: "", type: "integer" }], []),
        {}
      );
    });
  });

  describe("guild context", () => {
    const guilds = (...list: [string, string][]) => ({
      guilds: {
        cache: new Collection(list.map(([id, name]) => [id, { id, name }])),
      },
      users: { cache: new Collection() },
    });

    afterEach(() => CliContext.select(undefined));

    it("uses the only guild of the bot without choosing it", () => {
      CliContext.client = guilds(["1", "Alpha"]) as never;
      assert.equal(CliContext.guild?.id, "1");
      assert.equal(CliContext.isSelected, false);
    });

    it("needs a choice when the bot is in more than one guild", () => {
      CliContext.client = guilds(["1", "Alpha"], ["2", "Beta"]) as never;
      // Read through a function, assert.equal narrows the getter's type
      const current = () => CliContext.guild?.id;
      assert.equal(current(), undefined);

      CliContext.select(CliContext.find("beta") as never);
      assert.equal(current(), "2");
      assert.equal(CliContext.isSelected, true);
    });

    it("finds a guild by number, id, name or a unique part", () => {
      CliContext.client = guilds(["1", "Alpha"], ["2", "Alpine"], ["3", "Beta"]) as never;
      // Sorted by name: Alpha, Alpine, Beta
      assert.equal((CliContext.find("2") as { id: string }).id, "2");
      assert.equal((CliContext.find("3") as { id: string }).id, "3");
      assert.equal((CliContext.find("alpine") as { id: string }).id, "2");
      assert.match(CliContext.find("alp") as string, /More than one server/);
      assert.match(CliContext.find("gamma") as string, /No server matches/);
    });

    it("runs the guild commands", async () => {
      CliContext.client = guilds(["1", "Alpha"], ["2", "Beta"]) as never;
      assert.match(await runCliCommand("guild list"), /1\. Alpha \(1\)\n\t2\. Beta \(2\)/);
      assert.equal(await runCliCommand("guild use 2"), "Selected Beta (2)");
      assert.equal(await runCliCommand("guild current"), "Current server: Beta (2)");
      assert.equal(await runCliCommand("guild clear"), "Cleared the selected server");
    });
  });

  describe("runCliCommand", () => {
    it("explains an unknown command", async () => {
      assert.equal(
        await runCliCommand("nope"),
        'Unknown command "nope", type "help" for the list'
      );
    });

    it("shows the help of a group without a subcommand", async () => {
      assert.match(await runCliCommand("guild"), /^guild: [\s\S]*guild use <server>/);
    });

    it("shows the usage when an option is missing", async () => {
      assert.equal(
        await runCliCommand("guild use"),
        "Missing the option <server>\nUsage: guild use <server>"
      );
    });

    it("ignores an empty line", async () => {
      assert.equal(await runCliCommand("   "), "");
    });
  });

  describe("runLine on the web panel", () => {
    let folder: string;

    before(() => {
      folder = fs.mkdtempSync(path.join(os.tmpdir(), "web-surface-"));
      fs.writeFileSync(
        path.join(folder, "whoami.js"),
        `exports.default = {
          name: "whoami", description: "", guild: true,
          run: (context) => context.source + " in " + context.guildId,
        };`
      );
      const raw = `exports.default = {
        name: "raw", description: "",
        options: [{ name: "command", description: "", required: true, raw: true }],
        run: ({ options }) => "<" + options.command + ">",
      };`;
      fs.writeFileSync(path.join(folder, "raw.js"), raw);
      fs.mkdirSync(path.join(folder, "sub"));
      fs.writeFileSync(path.join(folder, "sub", "_group.js"), 'exports.default = { description: "Sub" };');
      fs.writeFileSync(path.join(folder, "sub", "raw.js"), raw);
      CommandRegistry.use(folder);
      CommandRegistry.initiate();
    });
    after(() => fs.rmSync(folder, { recursive: true, force: true }));

    it("runs the commands of every surface, as the web", async () => {
      assert.equal(await runLine("whoami", "web", "g1"), "web in g1");
      assert.equal(await runLine("whoami", "web"), "Choose a server first");
    });

    it("gives a raw option as it is typed, with its quotes and spaces", async () => {
      const typed = `tellraw @a {"text":"two  words, it's"}`;
      assert.equal(await runLine(`raw ${typed}`, "web"), `<${typed}>`);
      assert.equal(await runLine(`  raw   ${typed}  `, "web"), `<${typed}>`);
      assert.equal(await runLine("sub raw say raw", "web"), "<say raw>");
      // Quoted whole, as the other options may be
      assert.equal(await runLine('raw "say hello  there"', "web"), "<say hello  there>");
      // The page sends it apart from the line
      assert.equal(await runLine("raw", "web", undefined, [typed]), `<${typed}>`);
      assert.match(String(await runLine("raw", "web")), /Missing the option <command>/);
    });

    it("cannot run the commands kept for the console", async () => {
      for (const line of ["exit", "guild list", "help"])
        assert.equal(await runLine(line, "web"), `Unknown command "${line.split(" ")[0]}"`);
    });
  });

  describe("completeCli", () => {
    it("completes the command names", async () => {
      assert.deepEqual(await completeCli("gu"), [["guild"], "gu"]);
      assert.deepEqual(await completeCli("he"), [["help"], "he"]);
    });

    it("completes the subcommand names", async () => {
      assert.deepEqual(await completeCli("guild c"), [["clear", "current"], "c"]);
    });

    it("completes nothing for an unknown command", async () => {
      assert.deepEqual(await completeCli("nope x"), [[], "x"]);
    });
  });
});
