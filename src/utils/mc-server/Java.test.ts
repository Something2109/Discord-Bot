import assert from "node:assert/strict";
import { javaVersion, parseJavaVersion } from "./Java";

describe("Java", () => {
  it("reads the major version of java -version", () => {
    assert.equal(
      parseJavaVersion('openjdk version "21.0.2" 2024-01-16\nOpenJDK Runtime'),
      21
    );
    assert.equal(parseJavaVersion('java version "26.0.1" 2026-04-21 LTS'), 26);
    assert.equal(parseJavaVersion('java version "1.8.0_392"'), 8);
    assert.equal(parseJavaVersion('openjdk version "25" 2025-09-16'), 25);
    assert.equal(parseJavaVersion("not java"), undefined);
  });

  it("gives undefined for a java that cannot run", async () => {
    assert.equal(await javaVersion("no-such-java-program"), undefined);
  });
});
