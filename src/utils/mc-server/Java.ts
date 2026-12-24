import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Read the major version from the output of java -version,
 * like 21 from "21.0.2" or 8 from "1.8.0_392".
 */
function parseJavaVersion(output: string): number | undefined {
  const match = output.match(/version "(\d+)(?:\.(\d+))?/);
  if (!match) return undefined;
  const major = parseInt(match[1]);
  return major === 1 && match[2] ? parseInt(match[2]) : major;
}

/**
 * The major version of a java program.
 * @returns The version, or undefined if it cannot be run.
 */
function javaVersion(java: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    execFile(java, ["-version"], { timeout: 10_000 }, (error, stdout, stderr) =>
      resolve(error ? undefined : parseJavaVersion(`${stderr}\n${stdout}`))
    );
  });
}

/**
 * Refuse a java older than the one a version needs, the server would crash on start.
 * @param needed The major Java version the version needs, undefined if unknown.
 */
async function checkJava(java: string, version: string, needed: number | undefined) {
  if (!needed) return;

  const found = await javaVersion(java);
  if (found === undefined) {
    throw new Error(`cannot run "${java}", is Java installed?`);
  }
  if (found < needed) {
    throw new Error(
      `Minecraft ${version} needs Java ${needed}, "${java}" is Java ${found}. Install it and set mc.java`
    );
  }
}

/** Read java.home from the output of java -XshowSettings:properties. */
function parseJavaHome(output: string): string | undefined {
  return output.match(/^\s*java\.home = (.+?)\s*$/m)?.[1];
}

/** What java prints of its properties, undefined if it cannot be run. */
function javaSettings(java: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    execFile(java, ["-XshowSettings:properties", "-version"], { timeout: 10_000 }, (error, stdout, stderr) =>
      resolve(error ? undefined : `${stderr}\n${stdout}`)
    );
  });
}

/**
 * The java program itself. A launcher like the javapath of Oracle on Windows starts java as its child,
 * so its pid is not the one of the server and killing it leaves the server running.
 * @returns The java in java.home, or the given one if it cannot be found.
 */
async function realJava(java: string, settings = javaSettings): Promise<string> {
  const output = await settings(java);
  const home = output && parseJavaHome(output);
  if (!home) return java;
  const file = path.join(home, "bin", process.platform === "win32" ? "java.exe" : "java");
  return fs.existsSync(file) ? file : java;
}

export { checkJava, javaVersion, parseJavaHome, parseJavaVersion, realJava };
