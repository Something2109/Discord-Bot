import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ChannelType, Collection } from "discord.js";
import { readOptions, tokenize } from "../../utils/command/Cli";
import type { AnyCommand, Reply, Surface } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import cooldowns from "./cooldown/list";
import unset from "./cooldown/remove";
import cooldown from "./cooldown/set";
import add from "./exempt/add";
import list from "./exempt/list";
import remove from "./exempt/remove";
import ranking from "./ranking";
import chances from "./chance/list";
import unchance from "./chance/remove";
import chance from "./chance/set";

describe("word ranking limits", () => {
  let folder: string;
  const channels = new Collection([["11", { id: "11", name: "general", type: ChannelType.GuildText }]]);
  const roles = new Collection([["21", { id: "21", name: "Mod" }]]);
  const guild = { id: "g1", channels: { cache: channels }, roles: { cache: roles } };
  const client = { guilds: { cache: new Collection([["g1", guild]]) } };

  const run = async (command: AnyCommand, line = "", source: Surface = "cli") => {
    const options = readOptions(command.options, tokenize(line));
    if (typeof options === "string") return options;
    const result = await command.run({ source, client, guildId: "g1", options } as never);
    return typeof result === "string" ? result : result.description;
  };

  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "limits-"));
    Database.use(folder);
    Database.add("g1");
  });
  after(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  const quiet = (who: string, seconds: number, scope: string) =>
    `The cooldown of ${who} is now ${seconds} seconds: after an answer, the bot is silent for ${scope}.`;

  it("sets and shows the cooldown of the server", async () => {
    const order = "A user for a word first, then the user, then the word, then the server.";
    assert.equal(await run(cooldowns), `**The server**: none\n\n${order}`);
    assert.equal(await run(cooldown), "Missing the option <seconds>");
    assert.equal(await run(cooldown, "60"), quiet("the server", 60, "every word from everyone"));
    for (const wrong of ["-1", "86401"]) {
      assert.equal(await run(cooldown, wrong), "Give 0 to 86400 seconds, 0 for no cooldown.");
    }
    assert.equal(await run(cooldown, "0"), "Removed the cooldown of the server: every time counts.");
  });

  it("sets and removes the cooldown of a word, a user or both", async () => {
    Database.get("g1")!.words.add("rude");
    assert.equal(await run(cooldown, "5 RUDE"), quiet("rude", 5, "rude"));
    assert.equal(await run(cooldown, '7 "" <@123>'), quiet("every word of <@123>", 7, "every word from <@123>"));
    assert.equal(await run(cooldown, "0 rude 123"), "Removed the cooldown of rude for <@123>: every time counts.");
    assert.equal(await run(cooldown, "5 nope"), "The word nope is not tracked.");
    assert.equal(await run(cooldown, '5 "" someone'), "Give a user, like @Name or the id.");
    const listed = ["**rude**: 5 seconds", "**rude for <@123>**: none", "**every word of <@123>**: 7 seconds"];
    assert.ok((await run(cooldowns)).includes(listed.join("\n")));
    assert.match(await run(unset), /^Give a word, a user or both\. The cooldown of the server is changed with set/);
    assert.equal(await run(unset, "rude"), "Removed the cooldown of rude, the one of the server applies.");
    assert.equal(await run(unset, "rude"), "There is no cooldown of rude.");
  });

  it("exempts channels and roles", async () => {
    assert.equal(await run(list), "Every channel and role is counted.");
    assert.equal(await run(add, "#general"), "#general is now exempt: its messages are not counted nor answered.");
    assert.equal(await run(add, "11"), "#general is already exempt.");
    assert.equal(await run(add, "@Mod", "discord"), "<@&21> is now exempt: its messages are not counted nor answered.");
    assert.equal(await run(add, "nope"), "There is no channel or role nope in this server");
    assert.equal(await run(list), "#general\n@Mod");
    assert.equal(await run(list, "", "discord"), "<#11>\n<@&21>");
  });

  it("removes a deleted channel", async () => {
    const [saved] = channels.values();
    channels.delete("11");
    assert.equal(await run(list), "deleted channel 11\n@Mod");
    // A mention would only show as unknown
    assert.equal(await run(list, "", "discord"), "deleted channel 11\n<@&21>");
    assert.equal(await run(remove, "11"), "deleted channel 11 is counted again.");
    channels.set("11", saved);
    assert.equal(await run(remove, "#general"), "#general is not exempt.");
  });

  it("suggests what can be added, and only what can be removed", async () => {
    const suggest = (command: AnyCommand, typed: string, source: Surface) =>
      command.options![0].autocomplete!({ source, client, guildId: "g1", typed, given: {} } as never);
    assert.deepEqual(await suggest(add, "GEN", "discord"), [{ name: "#general", value: "11" }]);
    assert.deepEqual(await suggest(add, "#", "cli"), [{ name: "#general", value: "#general" }]);
    assert.deepEqual(await suggest(remove, "", "cli"), [{ name: "@Mod", value: "@Mod" }]);
  });

  it("tells apart the roles of one name", async () => {
    roles.set("22", { id: "22", name: "Mod" });
    const query = { source: "discord", client, guildId: "g1", typed: "mod", given: {} } as never;
    const names = (await add.options![0].autocomplete!(query)).map(({ name }) => name);
    roles.delete("22");
    assert.deepEqual(names, ["@Mod (21)", "@Mod (22)"]);
  });

  it("ranks a period", async () => {
    const words = Database.get("g1")!.words;
    words.add("bad");
    words.count(["bad"], "u1", new Date(2020, 0, 1));
    const fields = async (line: string) => {
      const options = readOptions(ranking.options, tokenize(line));
      return ((await ranking.run({ guildId: "g1", options } as never)) as Reply).fields;
    };
    assert.equal((await fields(""))?.length, 1);
    assert.equal((await fields('"" "" week'))?.length, 0);
    assert.equal(await run(ranking, '"" "" month'), "Nobody said a tracked word this month");
    assert.equal(await run(ranking, '"" "" year'), "The period must be all, week or month.");
  });

  it("lets only managers change the limits", () => {
    for (const command of [cooldown, unset, add, remove]) assert.equal(command.permission, "ManageGuild");
    for (const command of [cooldowns, list, ranking]) assert.equal(command.permission, undefined);
  });

  it("sets, shows and removes the chance of a reply, like the cooldown", async () => {
    Database.get("g1")!.words.add("sometimes");
    const order = "A user for a word first, then the user, then the word, then the server.";
    assert.equal(await run(chances), `**The server**: 1%\n\n${order}`);
    assert.equal(await run(chance), "Missing the option <percent>");
    assert.equal(await run(chance, "50"), "The chance of the server is now 50%, still counted every time.");
    assert.equal(await run(chance, "30 SOMETIMES"), "The chance of sometimes is now 30%, still counted every time.");
    assert.equal(
      await run(chance, '100 "" <@123>'),
      "The chance of every word of <@123> is now 100%, still counted every time."
    );
    assert.equal(await run(chance, "101"), "Give 0 to 100 percent, 100 to answer every time.");
    assert.equal(await run(chance, "50 nope"), "The word nope is not tracked.");
    const listed = ["**The server**: 50%", "**sometimes**: 30%", "**every word of <@123>**: 100%"];
    assert.equal(await run(chances), `${listed.join("\n")}\n\n${order}`);
    assert.match(await run(unchance), /^Give a word, a user or both\. The chance of the server is changed with set/);
    assert.equal(await run(unchance, "sometimes"), "Removed the chance of sometimes, the one of the server applies.");
    assert.equal(await run(unchance, "sometimes"), "There is no chance of sometimes.");
    for (const command of [chance, unchance]) assert.equal(command.permission, "ManageGuild");
    assert.equal(chances.permission, undefined);
  });
});
