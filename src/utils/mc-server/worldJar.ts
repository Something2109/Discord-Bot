import fs from "node:fs";
import type { ServerJar } from "./ServerJar";

/** The version written in the file of a world, or what is wrong in that file. */
type WorldVersion = { version?: string; error?: string };

/** How the server reads and writes the version of a world. */
type WorldVersions = {
  get(id: string): WorldVersion;
  set(id: string, version: string): void;
};

/** The jar to run a world with, and the version to write in the world once it starts. */
type WorldJar = { file: string; version?: string; toWrite?: string };

/**
 * Find the jar of the version of a world, downloading it if missing. Nothing is written in the world.
 */
async function worldJar(jar: ServerJar, id: string, versions?: WorldVersions): Promise<WorldJar> {
  if (jar.customJar) {
    if (!fs.existsSync(jar.customJar)) throw new Error(`The jar ${jar.customJar} set in MC_DIR does not exist`);
    return { file: jar.customJar };
  }

  const found = versions?.get(id) ?? {};
  // Writing a version over a file that cannot be read could upgrade the world for good
  if (found.error) throw new Error(`the file of the world ${id} is broken (${found.error}), fix it first`);
  if (!found.version) {
    // Replacing the jar of the owner by another version could break their world
    const left = jar.legacyJarLeft;
    if (left) {
      throw new Error(
        `The bot no longer runs a server.jar it did not download: set MC_DIR to ${left} to keep using it`
      );
    }
  }

  const version = found.version ?? (await jar.newestRelease());
  await jar.ensure(version);
  return { file: jar.fileOf(version), version, toWrite: found.version ? undefined : version };
}

export { WorldVersion, WorldVersions, worldJar };
