import assert from "node:assert/strict";
import { RESTJSONErrorCodes } from "discord.js";
import { SqliteStore } from "../database/Store";
import { SummaryStore, weeklySummaries } from "../database/WeeklySummaries";
import { dayKey } from "../words/period";
import { WeeklySummary, dueMonday } from "./WeeklySummary";

// Monday 28 December 2026
const at = (day: number, hour = 0, minute = 0) => new Date(2026, 11, day, hour, minute);

describe("dueMonday", () => {
  it("changes on Monday at 9:00", () => {
    assert.equal(dayKey(dueMonday(at(27, 23))), "2026-12-21");
    assert.equal(dayKey(dueMonday(at(28, 8, 59))), "2026-12-21");
    assert.equal(dayKey(dueMonday(at(28, 9))), "2026-12-28");
    assert.equal(dayKey(dueMonday(at(31, 3))), "2026-12-28");
  });
});

describe("WeeklySummary", () => {
  let store: SqliteStore;
  let links: SummaryStore;
  let sent: string[];
  let problem: Error | undefined;
  let empty: boolean;
  let summary: WeeklySummary;

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild("g1");
    links = weeklySummaries(store);
    links.set({ guildId: "g1", channelId: "c1", week: "2026-12-21" });
    sent = [];
    problem = undefined;
    empty = false;
    summary = new WeeklySummary({
      store: () => links,
      build: (guildId, monday) => (empty ? undefined : { description: `${guildId} ${dayKey(monday)}` }),
      async send(channelId, { description }) {
        if (problem) throw problem;
        sent.push(`${channelId} ${description}`);
      },
    });
  });
  afterEach(() => store.db.close());

  it("sends once a week, from Monday at 9:00", async () => {
    await summary.tick(at(28, 8, 59));
    assert.deepEqual(sent, []);
    await summary.tick(at(28, 9));
    await summary.tick(at(28, 9, 5));
    await summary.tick(at(30));
    assert.deepEqual(sent, ["c1 g1 2026-12-28"]);
  });

  it("sends late when the bot was off, and not again after a restart", async () => {
    await summary.tick(at(30, 15));
    assert.deepEqual(sent, ["c1 g1 2026-12-28"]);
    assert.equal(links.list()[0].week, "2026-12-28");
  });

  it("skips a week with nothing to tell", async () => {
    empty = true;
    await summary.tick(at(28, 9));
    empty = false;
    await summary.tick(at(28, 10));
    assert.deepEqual(sent, []);
  });

  it("tries again after a failure", async () => {
    problem = new Error("offline");
    await summary.tick(at(28, 9));
    problem = undefined;
    await summary.tick(at(28, 9, 5));
    assert.deepEqual(sent, ["c1 g1 2026-12-28"]);
  });

  it("forgets a deleted channel", async () => {
    problem = Object.assign(new Error("Unknown Channel"), { code: RESTJSONErrorCodes.UnknownChannel });
    await summary.tick(at(28, 9));
    assert.deepEqual(links.list(), []);
  });

  it("keeps the last week when the channel changes, and goes with the guild", () => {
    links.set({ guildId: "g1", channelId: "c2", week: "2026-12-28" });
    assert.deepEqual(links.list(), [{ guildId: "g1", channelId: "c2", week: "2026-12-21" }]);
    store.removeGuild("g1");
    assert.deepEqual(links.list(), []);
  });
});
