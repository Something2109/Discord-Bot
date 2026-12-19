import assert from "node:assert/strict";
import { sqliteRules } from "../database/SqliteRules";
import { SqliteStore } from "../database/Store";
import { CommandRule, CommandRules } from "./Rules";

describe("CommandRules", () => {
  it("takes each field from the closest code that sets it", () => {
    const rules: CommandRule[] = [
      { code: "*", roles: ["member"] },
      { code: "music.*", enabled: false },
      { code: "music.list", enabled: true, roles: [] },
    ];
    const find = (code: string) => CommandRules.find("g1", code, rules);

    assert.deepEqual(find("music.skip"), { enabled: false, roles: ["member"] });
    assert.deepEqual(find("music.list"), { enabled: true, roles: undefined });
    assert.deepEqual(find("ping"), { enabled: true, roles: ["member"] });
  });

  it("never limits the permission commands, nor outside a guild", () => {
    const rules: CommandRule[] = [{ code: "*", enabled: false }];
    assert.equal(CommandRules.find("g1", "permission.enable", rules).enabled, true);
    assert.equal(CommandRules.find(undefined, "music.skip", rules).enabled, true);
    assert.equal(CommandRules.find("g1", "music.skip", rules).enabled, false);
  });
});

describe("sqliteRules", () => {
  it("merges the changes and removes a rule left empty", () => {
    const store = new SqliteStore(":memory:");
    store.addGuild("g1");
    const rules = sqliteRules(store);

    rules.change("g1", "music.*", { enabled: false });
    rules.change("g1", "music.*", { roles: ["dj", "mod"] });
    assert.deepEqual(rules.list("g1"), [{ code: "music.*", enabled: false, roles: ["dj", "mod"] }]);

    rules.change("g1", "music.*", { enabled: null });
    assert.deepEqual(rules.list("g1"), [{ code: "music.*", enabled: undefined, roles: ["dj", "mod"] }]);

    rules.change("g1", "music.*", { roles: null });
    assert.deepEqual(rules.list("g1"), []);
    assert.deepEqual(rules.list("g2"), []);
  });
});
