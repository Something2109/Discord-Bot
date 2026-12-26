import assert from "node:assert/strict";
import { readPlanTime } from "./planTime";

describe("readPlanTime", () => {
  // Saturday 26 December 2026, 19:30
  const now = new Date(2026, 11, 26, 19, 30);
  const read = (text: string) => readPlanTime(text, now);

  it("reads an hour of today, or of tomorrow once it is past", () => {
    assert.deepEqual(read("20:00"), new Date(2026, 11, 26, 20));
    assert.deepEqual(read(" 20h30 "), new Date(2026, 11, 26, 20, 30));
    assert.deepEqual(read("20h"), new Date(2026, 11, 26, 20));
    assert.deepEqual(read("19:30"), new Date(2026, 11, 27, 19, 30));
    assert.deepEqual(read("9:05"), new Date(2026, 11, 27, 9, 5));
  });

  it("reads a day, also of the next year", () => {
    assert.deepEqual(read("28/12 20:00"), new Date(2026, 11, 28, 20));
    assert.deepEqual(read("2/1 8h"), new Date(2027, 0, 2, 8));
  });

  it("refuses what is not a time, a day that does not exist, and one too far", () => {
    for (const text of ["", "8", "25:00", "20:60", "20:0", "tomorrow", "28/12"]) {
      assert.match(String(read(text)), /Give a time like/, text);
    }
    assert.match(String(read("31/2 20:00")), /no day 31\/2/);
    assert.match(String(read("5/13 20:00")), /no day 5\/13/);
    assert.match(String(read("26/12 19:00")), /next 30 days/);
    assert.match(String(read("1/3 20:00")), /next 30 days/);
  });
});
