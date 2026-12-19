import assert from "node:assert/strict";
import { formatError, timestamp } from "./Logger";

describe("Logger", () => {
  describe("formatError", () => {
    it("shows the stack of an error", () => {
      const text = formatError(new Error("boom"));
      assert.match(text, /^Error: boom\n\s+at /);
    });

    it("shows the causes of an error", () => {
      const error = new Error("outer");
      (error as { cause?: unknown }).cause = new Error("inner");
      assert.match(formatError(error), /Error: outer[\s\S]*Caused by: Error: inner/);
    });

    it("shows each error of an AggregateError", () => {
      const error = new AggregateError([new Error("a"), "b"], "many");
      const text = formatError(error);
      assert.match(text, /\[0\] Error: a/);
      assert.match(text, /\[1\] b/);
    });

    it("keeps a string as it is", () => {
      assert.equal(formatError("plain"), "plain");
    });

    it("inspects the other values instead of crashing", () => {
      assert.equal(formatError(null), "null");
      assert.equal(formatError(undefined), "undefined");
      assert.equal(
        formatError({ code: 50013, message: "Missing Permissions" }),
        "{ code: 50013, message: 'Missing Permissions' }"
      );
    });

    it("stops following causes that loop", () => {
      const error = new Error("self");
      (error as { cause?: unknown }).cause = error;
      assert.doesNotThrow(() => formatError(error));
    });
  });

  describe("timestamp", () => {
    it("formats the local time the same on every machine", () => {
      assert.equal(
        timestamp(new Date(2026, 0, 5, 7, 8, 9)),
        "2026-01-05 07:08:09"
      );
    });
  });
});
