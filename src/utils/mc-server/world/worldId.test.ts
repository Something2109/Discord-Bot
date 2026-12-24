import assert from "node:assert/strict";
import { isGuildId, parseWorldId, worldId } from "./worldId";

describe("World id", () => {
  it("joins and splits the id of a world", () => {
    assert.equal(worldId("123456789012345678", "survival"), "123456789012345678/survival");
    assert.equal(worldId("", "old"), "old");
    const ref = { guildId: "123456789012345678", folder: "survival" };
    assert.deepEqual(parseWorldId("123456789012345678/survival"), ref);
    assert.deepEqual(parseWorldId("old"), { guildId: "", folder: "old" });
  });

  it("tells a guild folder from another name", () => {
    assert.equal(isGuildId("123456789012345678"), true);
    assert.equal(isGuildId("12345"), false);
    assert.equal(isGuildId("survival"), false);
  });
});
