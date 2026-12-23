import assert from "node:assert/strict";
import { escapeMarkdown } from "discord.js";
import { listText } from "./_list";

describe("mc-whitelist list", () => {
  it("shows the players and the state in one message", () => {
    assert.match(listText({ enabled: false, players: [] }), /off.*everyone/is);
    assert.match(listText({ enabled: true, players: [] }), /on.*no player/is);
    assert.match(listText({ enabled: true, players: ["Steve_01"] }), /1 player\b.*Steve_01/s);
    assert.match(listText({ enabled: true, players: ["Steve_01"] }, escapeMarkdown), /Steve\\_01/);
    const many = listText({ enabled: true, players: Array(1000).fill("_".repeat(16)) }, escapeMarkdown);
    assert.ok(many.length <= 4096, String(many.length));
    assert.match(many, /1000 players/);
    assert.match(many, /and \d+ more/);
    assert.equal(listText({ enabled: true, players: [], error: "Cannot read it" }), "Cannot read it");
  });
});
