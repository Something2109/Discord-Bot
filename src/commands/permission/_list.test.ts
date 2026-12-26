import assert from "node:assert/strict";
import type { AnyCommand } from "../../utils/command/Command";
import { CommandRegistry } from "../../utils/command/Registry";
import { CommandRules } from "../../utils/command/Rules";
import { LIMITS } from "../../utils/Updater";
import type { ReplyMessage } from "../../utils/web/types";

describe("permission list", () => {
  const list: AnyCommand = require("./list").default;
  const { codes } = CommandRegistry;
  const names = Array.from({ length: 98 }, (_, i) => `group.command-${i + 1}`);
  const roles = ["111111111111111111", "222222222222222222", "333333333333333333"];
  const client = { guilds: { cache: new Map() } };

  const run = async (source: string, page?: number) =>
    (await list.run({ source, client, guildId: "g1", options: { page } } as never)) as ReplyMessage;
  const shown = ({ description }: ReplyMessage) => description.match(/^group\.command-\d+(?=: on for )/gm) ?? [];

  before(() => {
    CommandRegistry.codes = () => names;
    CommandRules.store = {
      list: () => names.map((code) => ({ code, roles })),
      change() {},
      delete() {},
      byCode: () => [],
      removeExcept: () => [],
    };
  });
  after(() => {
    CommandRegistry.codes = codes;
    CommandRules.store = undefined;
  });

  it("shows every command on pages Discord does not cut", async () => {
    const seen: string[] = [];
    let page: number | undefined;
    do {
      const reply = await run("discord", page);
      assert.ok(reply.description.length <= LIMITS.description, `${reply.description.length} characters`);
      seen.push(...shown(reply));
      const next = reply.buttons?.find(({ label }) => label === "▶");
      page = next && !next.disabled ? Number(next.command.replace("permission list ", "")) : undefined;
    } while (page);
    assert.deepEqual(seen, names);
  });

  it("keeps the page inside the pages", async () => {
    const last = await run("discord", 99);
    assert.deepEqual(shown(last).slice(-1), names.slice(-1));
    assert.equal(last.buttons?.[1].disabled, true);
    assert.deepEqual(shown(await run("discord", -5)), shown(await run("discord")));
  });

  it("shows them all at once on the console and the web panel, which cut nothing", async () => {
    for (const source of ["cli", "web"]) {
      const reply = await run(source);
      assert.deepEqual(shown(reply), names, source);
      assert.equal(reply.buttons, undefined);
    }
  });
});
