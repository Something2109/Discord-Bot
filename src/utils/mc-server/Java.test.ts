import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { javaVersion, parseJavaHome, parseJavaVersion, realJava } from "./Java";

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

  it("reads java.home from the properties java prints", () => {
    const output = [
      "Property settings:",
      "    file.encoding = UTF-8",
      "    java.home = C:\\Program Files\\Java\\jdk-26.0.1",
      "    java.version = 26.0.1",
    ].join("\r\n");
    assert.equal(parseJavaHome(output), "C:\\Program Files\\Java\\jdk-26.0.1");
    assert.equal(parseJavaHome("no properties"), undefined);
  });

  it("keeps the java it was given when it cannot find java itself", async () => {
    assert.equal(await realJava("no-such-java-program"), "no-such-java-program");
  });

  it("finds java itself in the java.home its launcher prints", async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "java-"));
    const java = path.join(home, "bin", process.platform === "win32" ? "java.exe" : "java");
    fs.mkdirSync(path.dirname(java));
    fs.writeFileSync(java, "");
    try {
      const launcher = async () => `    java.home = ${home}\n`;
      assert.equal(await realJava("launcher", launcher), java);
      fs.rmSync(java);
      assert.equal(await realJava("launcher", launcher), "launcher", "a home without java is not used");
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });
});
