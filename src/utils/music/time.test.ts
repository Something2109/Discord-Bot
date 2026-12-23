import assert from "node:assert/strict";
import { formatTime, parseTime } from "./time";

describe("song times", () => {
  it("reads seconds, minutes and hours", () => {
    assert.equal(parseTime("90"), 90);
    assert.equal(parseTime(" 1:30 "), 90);
    assert.equal(parseTime("1:02:03"), 3723);
    assert.equal(parseTime("0"), 0);
  });

  it("refuses what is not a time", () => {
    for (const text of ["", "abc", "-5", "1.5", "1:75", "1:75:00", "1:2:3:4", "1:", ":30"]) {
      assert.equal(parseTime(text), undefined, text);
    }
  });

  it("writes a time", () => {
    assert.equal(formatTime(0), "0:00");
    assert.equal(formatTime(90.7), "1:30");
    assert.equal(formatTime(3723), "1:02:03");
  });
});
