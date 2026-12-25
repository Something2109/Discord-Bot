import type { VersionInfo, VersionList } from "../web/types";
import type { ServerJar } from "./ServerJar";

/** The releases of Mojang listed after the downloaded versions. */
const RELEASES = 20;

/**
 * The downloaded versions, newest release first, then the newest releases of Mojang not downloaded.
 * The downloaded ones are still listed when Mojang cannot be reached.
 */
async function versionTable(jar: Pick<ServerJar, "cached" | "versions">): Promise<VersionList> {
  const downloaded: VersionInfo[] = jar.cached
    .map((stored) => ({
      id: stored.version,
      type: stored.type ?? "release",
      released: stored.releaseTime,
      downloaded: { size: stored.size, java: stored.java },
    }))
    .sort((a, b) => (b.released ?? "").localeCompare(a.released ?? ""));

  try {
    const have = new Set(downloaded.map((version) => version.id));
    const releases = (await jar.versions())
      .filter((version) => !have.has(version.id))
      .slice(0, RELEASES)
      .map(({ id, type, releaseTime }) => ({ id, type, released: releaseTime }));
    return { versions: [...downloaded, ...releases] };
  } catch (error) {
    return { versions: downloaded, error: `Cannot reach Mojang: ${(error as Error).message}` };
  }
}

export { versionTable };
