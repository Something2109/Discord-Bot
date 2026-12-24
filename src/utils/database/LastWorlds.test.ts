import assert from "node:assert/strict";
import { SqliteLastWorlds } from "./LastWorlds";
import { SqliteStore } from "./Store";

const G1 = "111111111111111111";
const G2 = "222222222222222222";

describe("SqliteLastWorlds", () => {
  let store: SqliteStore;
  let lastWorlds: SqliteLastWorlds;

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild(G1);
    lastWorlds = new SqliteLastWorlds(store);
  });

  afterEach(() => store.db.close());

  it("remembers the last world of the bot and of each guild", () => {
    lastWorlds.set("", `${G1}/a`);
    lastWorlds.set(G1, `${G1}/a`);
    assert.equal(lastWorlds.get(""), `${G1}/a`);
    assert.equal(lastWorlds.get(G1), `${G1}/a`);
    assert.equal(lastWorlds.get(G2), undefined);
  });

  it("replaces the last world of a guild", () => {
    lastWorlds.set(G1, `${G1}/a`);
    lastWorlds.set(G1, `${G1}/b`);
    assert.equal(lastWorlds.get(G1), `${G1}/b`);
  });

  it("keeps the last world of a guild the bot left", () => {
    lastWorlds.set(G1, `${G1}/a`);
    assert.equal(store.removeGuild(G1), true);
    assert.equal(lastWorlds.get(G1), `${G1}/a`);
  });
});
