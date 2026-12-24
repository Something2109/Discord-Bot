import { execFile } from "node:child_process";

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

export { checkJava, javaVersion, parseJavaVersion };
