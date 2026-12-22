import assert from "node:assert/strict";
import { voiceRefusal } from "./voiceRule";

describe("voiceRefusal", () => {
  const other = { botChannel: "a", memberChannel: "b", listeners: 1, canMove: false };

  it("keeps the bot with its listeners", () => {
    assert.match(voiceRefusal(other)!, /<#a>/);
    assert.ok(voiceRefusal({ ...other, memberChannel: undefined }));
  });

  it("lets the same channel, an empty one, a free bot or a moderator through", () => {
    for (const change of [{ memberChannel: "a" }, { listeners: 0 }, { botChannel: undefined }, { canMove: true }]) {
      assert.equal(voiceRefusal({ ...other, ...change }), undefined);
    }
  });
});
