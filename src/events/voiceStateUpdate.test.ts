import assert from "node:assert/strict";
import { MusicManager } from "../utils/music/MusicManager";

describe("voiceStateUpdate", () => {
  const execute: (state: never) => void = require("./voiceStateUpdate").execute;
  const destroyed: string[] = [];
  const destroy = MusicManager.destroy;

  before(() => {
    MusicManager.destroy = (guildId: string) => void destroyed.push(guildId);
  });
  after(() => {
    MusicManager.destroy = destroy;
  });
  beforeEach(() => (destroyed.length = 0));

  /** Someone leaves a channel where the given members stay. */
  const leave = (members: { id: string; bot: boolean }[]) =>
    execute({
      client: { user: { id: "me" } },
      guild: { id: "g1" },
      channel: { members: new Map(members.map((member) => [member.id, { user: member }])) },
    } as never);

  it("leaves when only bots stay with the bot", () => {
    leave([{ id: "me", bot: true }, { id: "other-bot", bot: true }]);
    assert.deepEqual(destroyed, ["g1"]);
  });

  it("stays while someone listens, and in a channel it is not in", () => {
    leave([{ id: "me", bot: true }, { id: "user", bot: false }]);
    leave([{ id: "other-bot", bot: true }]);
    assert.deepEqual(destroyed, []);
  });
});
