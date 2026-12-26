import assert from "node:assert/strict";
import { PlayerDeaths } from "../database/PlayerDeaths";
import { PlaySessions } from "../database/PlaySessions";
import { SqliteStore } from "../database/Store";
import { PlayTimes } from "./PlayTimes";
import { ServerStatus } from "./Server";
import { G1, serverHarness, tick } from "./serverHarness";

const G2 = "222222222222222222";
const MINUTE = 60_000;

describe("PlayTimes", () => {
  const h = serverHarness();
  let store: SqliteStore;

  beforeEach(() => (store = new SqliteStore(":memory:")));
  // Before the one of the harness, which closes the servers: they still save their players
  after(() => store.db.close());

  const sessions = () => new PlaySessions(store);
  const deaths = () => new PlayerDeaths(store);
  const join = (name: string) => h.child.print(`${name}[/127.0.0.1:5000] logged in with entity id 1 at (0, 64, 0)`);
  const leave = (name: string) => h.child.print(`${name} lost connection: Disconnected`);

  async function online() {
    const server = h.makeServer();
    const times = new PlayTimes(server, sessions, deaths);
    await server.start();
    h.child.print('Done (1.0s)! For help, type "help"');
    await tick();
    return { server, times };
  }
  /** The players of a guild, each with its minutes of all time. */
  const minutes = (times: PlayTimes, guildId = G1) =>
    Object.fromEntries(times.list(guildId).map(({ player, all }) => [player, Math.round(all / 60)]));

  it("counts who is in the game, for the guild of the world only", async () => {
    const { times } = await online();
    join("Steve");
    await tick();
    times.update(Date.now() + 10 * MINUTE);

    assert.deepEqual(minutes(times), { Steve: 10 });
    assert.equal(times.list(G1)[0].online, true);
    assert.deepEqual(times.list(G2), []);
  });

  it("counts the deaths of who is in the game, for the guild of the world only", async () => {
    const { times } = await online();
    join("Steve");
    h.child.print("Steve drowned");
    h.child.print("System chat: Steve was slain by Zombie");
    h.child.print("Nobody drowned");
    await tick();
    assert.deepEqual(times.list(G1).map(({ player, deaths }) => [player, deaths]), [
      ["Steve", { week: 2, month: 2, all: 2 }],
    ]);
    assert.equal(deaths().totals(G2, 0, 0).size, 0);
  });

  it("stops counting who left, and counts a new visit apart", async () => {
    const { times } = await online();
    join("Steve");
    await tick();
    leave("Steve");
    await tick();
    assert.equal(times.list(G1)[0].online, false);
    times.update(Date.now() + 10 * MINUTE);
    assert.deepEqual(minutes(times), { Steve: 0 });

    join("Steve");
    await tick();
    times.update(Date.now() + 5 * MINUTE);
    assert.deepEqual(minutes(times), { Steve: 5 });
  });

  it("ends every session when the server crashes", async () => {
    const { server, times } = await online();
    join("Steve");
    join("Alex");
    await tick();
    h.child.close(1);
    await tick();
    assert.equal(await server.status(), ServerStatus.Offline);
    assert.deepEqual(times.list(G1).map(({ online }) => online), [false, false]);
    times.update(Date.now() + 10 * MINUTE);
    assert.deepEqual(minutes(times), { Alex: 0, Steve: 0 });
  });

  it("keeps the game running when the times cannot be saved", async () => {
    const server = h.makeServer();
    let broken = true;
    const times = new PlayTimes(server, () => {
      if (broken) throw new Error("disk is full");
      return sessions();
    }, deaths);
    await server.start();
    h.child.print('Done (1.0s)! For help, type "help"');
    join("Steve");
    await tick();
    assert.deepEqual(server.playerList.map(({ name }) => name), ["Steve"]);

    broken = false;
    times.update(Date.now() + 3 * MINUTE);
    times.update(Date.now() + 4 * MINUTE);
    // From when the player joined, not from when the disk had room again
    assert.deepEqual(minutes(times), { Steve: 4 });
  });
});
