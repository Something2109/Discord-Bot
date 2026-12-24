import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Logger } from "../Logger";

const MANIFEST_URL =
  "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
/** How long the version list is kept before asking Mojang again. */
const MANIFEST_CACHE_MS = 10 * 60 * 1000;
const logger = new Logger("JAR");

/**
 * True for a name a version can have. A version names a folder, so this keeps it inside the store.
 */
const isVersionName = (id: unknown): boolean => typeof id === "string" && /^\w[\w.-]{0,63}$/.test(id);

type Fetch = typeof fetch;

/**
 * A version of the Mojang version list.
 */
type VersionEntry = {
  id: string;
  /** release, snapshot, old_beta or old_alpha. */
  type: string;
  url: string;
  releaseTime: string;
};

/**
 * A version downloaded in the store.
 */
type InstalledJar = {
  version: string;
  sha1: string;
  /** The major Java version the server needs, like 21. */
  java?: number;
  /** Missing for the versions stored by an older bot. */
  type?: VersionEntry["type"];
  releaseTime?: string;
  downloaded?: string;
};

type Manifest = {
  latest: { release: string; snapshot: string };
  versions: VersionEntry[];
};

/**
 * Where a version was found: in the store, or downloaded.
 */
type EnsureResult = {
  version: string;
  from: "store" | "download";
};

/**
 * How a version was installed: it was already the current one,
 * it was in the store, or it was downloaded.
 */
type InstallResult = {
  version: string;
  from: "current" | EnsureResult["from"];
};

/**
 * The server jars, one per version, each downloaded from Mojang once:
 *
 *   <directory>/versions/<version>/server.jar
 *   <directory>/versions/<version>/version.json
 *
 * Each world picks its version. A jar given in MC_DIR is used as it is instead.
 * The current-version file of an older bot is still read.
 */
class ServerJar {
  private manifest?: { data: Manifest; time: number };
  private installing?: string;

  /**
   * @param directory The folder of the server.
   * @param customJar A jar chosen by the owner, never changed by the bot.
   */
  constructor(
    private readonly directory: string,
    private readonly fetcher: Fetch = fetch,
    public readonly customJar?: string
  ) {
    if (!customJar) this.migrate();
  }

  private get storePath() {
    return path.join(this.directory, "versions");
  }

  private get currentFile() {
    return path.join(this.directory, "current-version");
  }

  /** The server.jar of the versions before the store. */
  private get legacyJar() {
    return path.join(this.directory, "server.jar");
  }

  /**
   * The jar of a version of the store, stored or not.
   */
  fileOf(version: string) {
    if (!isVersionName(version)) throw new Error(`"${version}" is not a version name`);
    return path.join(this.storePath, version, "server.jar");
  }

  private infoOf(version: string) {
    return path.join(this.storePath, version, "version.json");
  }

  // Kept until the commands move to versions per world
  get file(): string | undefined {
    if (this.customJar) return this.customJar;
    const current = this.installed;
    return current ? this.fileOf(current.version) : undefined;
  }

  // Kept until the commands move to versions per world
  get exists() {
    const file = this.file;
    return !!file && fs.existsSync(file);
  }

  /**
   * True if the jar is the owner's, not one of the store.
   */
  get isCustom() {
    return !!this.customJar;
  }

  /**
   * The server.jar of the owner that migrate() could not move, which the bot no longer runs.
   */
  get legacyJarLeft(): string | undefined {
    return !this.customJar && fs.existsSync(this.legacyJar) ? this.legacyJar : undefined;
  }

  // Kept until the commands move to versions per world
  get installed(): InstalledJar | undefined {
    if (this.customJar) return undefined;
    const version = this.legacyVersion();
    return version ? this.info(version) : undefined;
  }

  /**
   * The version an older bot chose for every world, read only to move the worlds.
   */
  legacyVersion(): string | undefined {
    try {
      const version = fs.readFileSync(this.currentFile, "utf8").trim();
      if (!version) return undefined;
      if (isVersionName(version)) return version;
      logger.warn(`Ignoring ${this.currentFile}: "${version.slice(0, 80)}" is not a version name`);
      return undefined;
    } catch (error) {
      // No file means no version was chosen yet
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        logger.warn(`Cannot read the chosen version: ${(error as Error).message}`);
      }
      return undefined;
    }
  }

  /**
   * The versions in the store, newest download first, with their size.
   */
  get cached(): (InstalledJar & { size: number })[] {
    if (!fs.existsSync(this.storePath)) return [];
    return fs
      .readdirSync(this.storePath)
      .map((version) => this.info(version))
      .filter((info): info is InstalledJar => info !== undefined)
      .map((info) => ({
        ...info,
        size: fs.statSync(this.fileOf(info.version)).size,
      }))
      .sort((a, b) => (b.downloaded ?? "").localeCompare(a.downloaded ?? ""));
  }

  /**
   * The version being downloaded, if any.
   */
  get busy() {
    return this.installing;
  }

  /**
   * The versions of Mojang, newest first.
   * @param snapshots Also the snapshots, pre-releases and old versions.
   */
  async versions(snapshots = false): Promise<VersionEntry[]> {
    const { versions } = await this.getManifest();
    return snapshots
      ? versions
      : versions.filter((version) => version.type === "release");
  }

  /**
   * The latest release and snapshot.
   */
  async latest() {
    return (await this.getManifest()).latest;
  }

  /**
   * Find a version of Mojang by its exact id.
   */
  async find(id: string): Promise<VersionEntry | undefined> {
    return (await this.versions(true)).find((version) => version.id === id);
  }

  /**
   * True if the first version came out before the second.
   * Uses the store first, so it works without Mojang for stored versions.
   */
  async isOlder(first: string, second: string) {
    const time = async (id: string) =>
      this.info(id)?.releaseTime ?? (await this.find(id))?.releaseTime;
    const [a, b] = await Promise.all([time(first), time(second)]);
    return !!a && !!b && a < b;
  }

  /**
   * The latest release of Mojang, or without Mojang the stored version that came out last.
   */
  async newestRelease(): Promise<string> {
    try {
      return (await this.latest()).release;
    } catch (error) {
      const newest = this.cached
        // The type of a version stored by an older bot is unknown: taken as a release, it can still be used
        .filter((info) => info.releaseTime && (info.type ?? "release") === "release")
        .sort((a, b) => b.releaseTime!.localeCompare(a.releaseTime!))[0];
      if (!newest) throw new Error("cannot reach Mojang and no version is downloaded yet");
      logger.warn(`Using ${newest.version}, the newest downloaded version: ${(error as Error).message}`);
      return newest.version;
    }
  }

  // Kept until the commands move to versions per world
  async update() {
    return this.install((await this.latest()).release);
  }

  /**
   * Make sure a version is in the store, downloading it if missing.
   * A stored jar is checked first, a damaged one is downloaded again.
   */
  async ensure(id: string): Promise<EnsureResult> {
    this.fileOf(id);
    if (this.customJar) {
      throw new Error(
        `MC_DIR points to the jar ${this.customJar}, which the bot does not change`
      );
    }
    if (this.installing) {
      throw new Error(`The version ${this.installing} is being downloaded`);
    }

    this.installing = id;
    try {
      if (await this.verify(id)) return { version: id, from: "store" };
      await this.download(id);
      return { version: id, from: "download" };
    } finally {
      this.installing = undefined;
    }
  }

  // Kept until the commands move to versions per world
  async install(id: string): Promise<InstallResult> {
    const wasCurrent = this.installed?.version === id;
    const result = await this.ensure(id);
    this.select(id);
    return wasCurrent && result.from === "store" ? { version: id, from: "current" } : result;
  }

  /**
   * Remove a version from the store.
   */
  remove(id: string) {
    if (!this.info(id)) throw new Error(`${id} is not in the store`);
    // Until the commands move to versions per world, the current one still runs
    if (this.installed?.version === id) {
      throw new Error(`${id} is the current version, install another first`);
    }
    if (this.installing === id) {
      throw new Error(`${id} is being downloaded`);
    }
    fs.rmSync(path.join(this.storePath, id), { recursive: true, force: true });
  }

  // Kept until the commands move to versions per world
  async ensureCurrent() {
    if (this.customJar) {
      if (!fs.existsSync(this.customJar)) {
        throw new Error(`The jar ${this.customJar} set in MC_DIR does not exist`);
      }
      return;
    }

    const current = this.installed;
    // Downloaded again if damaged
    if (current) return void (await this.install(current.version));
    // Replacing the jar of the owner by another version could break their world
    const left = this.legacyJarLeft;
    if (left) {
      throw new Error(
        `The bot no longer runs a server.jar it did not download: set MC_DIR to ${left} to keep using it`
      );
    }
    await this.update();
  }

  /**
   * Move the server.jar installed by an older bot into the store.
   */
  private migrate() {
    if (!fs.existsSync(this.legacyJar)) return;
    const oldInfo = `${this.legacyJar}.version.json`;
    // The bot cannot tell which version a jar without its file is, so it no longer runs it
    const unmovable = (reason: string) =>
      logger.warn(`${this.legacyJar} is no longer run (${reason}): set MC_DIR to it to keep running it`);
    if (!fs.existsSync(oldInfo)) return unmovable("its version is unknown");

    try {
      const info: InstalledJar = JSON.parse(fs.readFileSync(oldInfo, "utf8"));
      if (!this.info(info.version)) {
        fs.mkdirSync(path.dirname(this.fileOf(info.version)), { recursive: true });
        fs.renameSync(this.legacyJar, this.fileOf(info.version));
        fs.writeFileSync(this.infoOf(info.version), JSON.stringify(info));
      } else {
        fs.rmSync(this.legacyJar);
      }
      fs.rmSync(oldInfo);
      if (!this.installed) this.select(info.version);
    } catch (error) {
      unmovable((error as Error).message);
    }
  }

  // Kept until the commands move to versions per world
  private select(id: string) {
    fs.mkdirSync(this.directory, { recursive: true });
    fs.writeFileSync(this.currentFile, id);
  }

  /**
   * The information of a stored version, undefined if it is not stored.
   */
  info(id: string): InstalledJar | undefined {
    if (!isVersionName(id) || !fs.existsSync(this.fileOf(id))) return undefined;
    try {
      const info: InstalledJar = JSON.parse(fs.readFileSync(this.infoOf(id), "utf8"));
      return info.version === id && info.sha1 ? info : undefined;
    } catch (error) {
      logger.warn(`Ignoring the version ${id}: ${(error as Error).message}`);
      return undefined;
    }
  }

  /**
   * True if the version is stored and its jar has the expected hash.
   */
  private async verify(id: string) {
    const info = this.info(id);
    if (!info) return false;
    const hash = crypto.createHash("sha1");
    await pipeline(fs.createReadStream(this.fileOf(id)), hash);
    return hash.digest("hex") === info.sha1;
  }

  private async getManifest(): Promise<Manifest> {
    const cached = this.manifest;
    if (cached && Date.now() - cached.time < MANIFEST_CACHE_MS) {
      return cached.data;
    }
    let data: Manifest;
    try {
      data = await this.getJson(MANIFEST_URL);
      if (!data.latest || !Array.isArray(data.versions)) {
        throw new Error("The version list of Mojang has an unknown format");
      }
    } catch (error) {
      // Mojang down or no network: an old list is better than none
      if (!cached) throw error;
      logger.warn(`Using the version list of ${new Date(cached.time).toLocaleString()}: ${(error as Error).message}`);
      return cached.data;
    }
    this.manifest = { data, time: Date.now() };
    return data;
  }

  private async getJson(url: string): Promise<any> {
    const response = await this.fetcher(url);
    if (!response.ok) {
      throw new Error(`Cannot download ${url}: HTTP ${response.status}`);
    }
    return response.json();
  }

  /**
   * Download a version into the store: to a temporary file first,
   * checked with its hash, so a failed download never leaves a broken jar.
   */
  private async download(id: string) {
    const entry = await this.find(id);
    if (!entry) throw new Error(`There is no version ${id}`);

    const details = await this.getJson(entry.url);
    const server = details.downloads?.server;
    if (!server?.url || !server?.sha1) {
      throw new Error(`The version ${id} has no server download`);
    }

    const jar = this.fileOf(id);
    const temporary = `${jar}.download`;
    fs.mkdirSync(path.dirname(jar), { recursive: true });

    try {
      const response = await this.fetcher(server.url);
      if (!response.ok || !response.body) {
        throw new Error(`Cannot download the server: HTTP ${response.status}`);
      }

      const hash = crypto.createHash("sha1");
      const body = Readable.fromWeb(response.body as any);
      body.on("data", (chunk) => hash.update(chunk));
      await pipeline(body, fs.createWriteStream(temporary));

      const actual = hash.digest("hex");
      if (actual !== server.sha1) {
        throw new Error(
          `The downloaded server is damaged: SHA-1 ${actual} instead of ${server.sha1}`
        );
      }
      fs.renameSync(temporary, jar);
      const info: InstalledJar = {
        version: id,
        sha1: server.sha1,
        java: details.javaVersion?.majorVersion,
        type: entry.type,
        releaseTime: entry.releaseTime,
        downloaded: new Date().toISOString(),
      };
      fs.writeFileSync(this.infoOf(id), JSON.stringify(info));
    } finally {
      fs.rmSync(temporary, { force: true });
      // Do not leave an empty folder after a failed download
      const folder = path.dirname(jar);
      if (fs.existsSync(folder) && fs.readdirSync(folder).length === 0) {
        fs.rmSync(folder, { recursive: true });
      }
    }
  }
}

export { ServerJar, Fetch, isVersionName };
