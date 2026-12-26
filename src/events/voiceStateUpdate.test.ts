import assert from "node:assert/strict";
import { MusicManager } from "../utils/music/MusicManager";

describe("voiceStateUpdate", () => {
  const execute: (oldState: never, newState: never) => void = require("./voiceStateUpdate").execute;
  const destroyed: string[] = [];
  const destroy = MusicManager.destroy;

  before(() => {
    MusicManager.destroy = (guildId: string) => void destroyed.push(guildId);
  });
  after(() => {
    MusicManager.destroy = destroy;
  });
  beforeEach(() => (destroyed.length = 0));

  type Member = { id: string; bot: boolean };
  /** The channel of someone with its members, or no channel. */
  const state = (id: string, members?: Member[]) =>
    ({
      id,
      client: { user: { id: "me" } },
      guild: { id: "g1" },
      channel: members && { members: new Map(members.map((member) => [member.id, { user: member }])) },
    }) as never;

  /** Someone leaves a channel where the given members stay. */
  const leave = (members: Member[]) => execute(state("user", members), state("user"));

  it("leaves when only bots stay with the bot", () => {
    leave([{ id: "me", bot: true }, { id: "other-bot", bot: true }]);
    assert.deepEqual(destroyed, ["g1"]);
  });

  it("leaves when it is moved to a channel without listeners, not when it joins one", () => {
    const me = { id: "me", bot: true };
    const user = { id: "user", bot: false };
    execute(state("me"), state("me", [me]));
    execute(state("me", [user]), state("me", [me, { id: "other", bot: false }]));
    assert.deepEqual(destroyed, []);
    execute(state("me", [user]), state("me", [me]));
    assert.deepEqual(destroyed, ["g1"]);
  });

  it("stays while someone listens, and in a channel it is not in", () => {
    leave([{ id: "me", bot: true }, { id: "user", bot: false }]);
    leave([{ id: "other-bot", bot: true }]);
    assert.deepEqual(destroyed, []);
  });
});
