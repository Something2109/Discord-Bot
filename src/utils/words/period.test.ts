import assert from "node:assert/strict";
import { dayKey, periodStart } from "./period";

describe("periodStart", () => {
  const start = (period: "week" | "month", ...date: [number, number, number, number?]) =>
    periodStart(period, new Date(...date));

  it("starts the week on Monday", () => {
    assert.equal(start("week", 2026, 11, 21), "2026-12-21");
    assert.equal(start("week", 2026, 11, 23, 23), "2026-12-21");
    assert.equal(start("week", 2026, 11, 27), "2026-12-21");
    // Over two years
    assert.equal(start("week", 2027, 0, 1), "2026-12-28");
  });

  it("starts the month on its first day", () => {
    assert.equal(start("month", 2026, 11, 1), "2026-12-01");
    assert.equal(start("month", 2026, 11, 31, 23), "2026-12-01");
  });

  it("writes a day in the local time", () => {
    assert.equal(dayKey(new Date(2026, 0, 5, 0, 1)), "2026-01-05");
    assert.equal(dayKey(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  });
});
