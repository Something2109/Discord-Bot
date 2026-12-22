import assert from "node:assert/strict";
import { LogBuffer } from "./LogBuffer";

describe("LogBuffer", () => {
  it("gives the lines after an id, all of them for an id it never had", () => {
    const log = new LogBuffer();
    assert.deepEqual(log.since(), { lines: [], last: 0 });
    log.add("one");
    log.add("two");
    assert.deepEqual(log.since(1), { lines: [{ id: 2, text: "two" }], last: 2 });
    assert.deepEqual(log.since(2).lines, []);
    assert.equal(log.since(99).lines.length, 2);
  });

  it("drops the oldest lines", () => {
    const log = new LogBuffer();
    for (let i = 1; i <= 501; i++) log.add(String(i));
    const { lines } = log.since();
    assert.equal(lines.length, 500);
    assert.equal(lines[0].text, "2");
  });
});
