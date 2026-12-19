import assert from "node:assert/strict";
import { readRoles } from "./roles";

describe("readRoles", () => {
  const cache = new Map([
    ["111", { id: "111", name: "DJ" }],
    ["222", { id: "222", name: "Game Mod" }],
  ]);

  it("reads mentions, ids and names", () => {
    assert.deepEqual(readRoles("<@&111> 222", cache), ["111", "222"]);
    assert.deepEqual(readRoles("@dj, game mod", cache), ["111", "222"]);
    assert.deepEqual(readRoles("DJ DJ", cache), ["111"]);
  });

  it("gives no role for everyone, and refuses an unknown role", () => {
    assert.deepEqual(readRoles("everyone", cache), []);
    assert.equal(readRoles("Admin", cache), "There is no role Admin in this server");
    assert.equal(readRoles(" , ", cache), "Give at least one role, or everyone");
  });
});
