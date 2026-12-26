import assert from "node:assert/strict";
import { GamePlans, MAX_PLAYERS } from "../database/GamePlans";
import { SqliteStore } from "../database/Store";
import { MAX_LATE, PlanRunner } from "./PlanRunner";

describe("PlanRunner", () => {
  let store: SqliteStore;
  let plans: GamePlans;
  let started: string[];
  let sent: [string, string[], string][];
  let problem: { start?: Error; send?: Error };
  let runner: PlanRunner;

  const add = (time: number, guildId = "g1") =>
    plans.add({ guildId, channelId: "c1", authorId: "1", world: "w", time });

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild("g1");
    store.addGuild("g2");
    plans = new GamePlans(store);
    started = [];
    sent = [];
    problem = {};
    runner = new PlanRunner({
      plans: () => plans,
      async start({ world }) {
        if (problem.start) throw problem.start;
        started.push(world);
        return "Starting";
      },
      async send(...message) {
        if (problem.send) throw problem.send;
        sent.push(message);
      },
    });
  });
  afterEach(() => store.db.close());

  it("starts the server and calls the players at the time, once", async () => {
    const { id } = add(1000);
    plans.join(id, "2");
    plans.join(id, "2");
    await runner.tick(999);
    assert.deepEqual(started, []);
    await runner.tick(1000);
    await runner.tick(1001);
    assert.deepEqual(started, ["w"]);
    assert.deepEqual(sent, [["c1", ["1", "2"], "Starting"]]);
    assert.deepEqual(plans.list("g1"), []);
  });

  it("does nothing when nobody comes any more", async () => {
    plans.leave(add(1000).id, "1");
    await runner.tick(1000);
    assert.deepEqual([started, sent, plans.list("g1")], [[], [], []]);
  });

  it("starts a little late, and only tells it when it is too late", async () => {
    add(1000);
    await runner.tick(1000 + MAX_LATE);
    assert.equal(started.length, 1);
    add(1000);
    await runner.tick(1001 + MAX_LATE);
    assert.equal(started.length, 1);
    assert.match(sent[1][2], /bot was off/);
  });

  it("calls the players even if the server fails, and goes on with the other plans", async () => {
    add(1000);
    problem = { start: new Error("no java") };
    await runner.tick(1000);
    assert.match(sent[0][2], /could not be started/);

    add(1000);
    add(1000, "g2");
    problem = { send: new Error("no channel") };
    await runner.tick(1000);
    assert.equal(started.length, 2);
    assert.deepEqual([plans.list("g1"), plans.list("g2")], [[], []]);
  });

  it("keeps the plans of each guild apart, with a limit of players", () => {
    const { id } = add(1000);
    assert.equal(plans.get("g2", id), undefined);
    for (let user = 2; user <= MAX_PLAYERS; user++) assert.equal(plans.join(id, String(user)), true);
    assert.equal(plans.join(id, "late"), false);
    assert.equal(plans.join(id, "1"), true, "already in");
    store.removeGuild("g1");
    assert.deepEqual(plans.list("g1"), []);
  });
});
