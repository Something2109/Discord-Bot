import assert from "node:assert/strict";
import { findGuild } from "./findGuild";

describe("findGuild", () => {
  const guilds = [
    { id: "111111111111111111", name: "Home" },
    { id: "222222222222222222", name: "Twins" },
    { id: "333333333333333333", name: "twins" },
  ];

  it("finds a guild of the bot by its id or its name", () => {
    assert.deepEqual(findGuild(guilds, "111111111111111111"), { id: "111111111111111111" });
    assert.deepEqual(findGuild(guilds, "home"), { id: "111111111111111111" });
  });

  it("refuses an id of a guild the bot is not in, and a name of two guilds", () => {
    assert.match(findGuild(guilds, "999999999999999999") as string, /no server named or with the id/);
    assert.match(findGuild(guilds, "Nowhere") as string, /no server/);
    assert.match(findGuild(guilds, "TWINS") as string, /More than one server.*222222222222222222/);
  });
});
