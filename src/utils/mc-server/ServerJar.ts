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
  releaseTime?: string;
  downloaded?: string;
};

type Manifest = {
  latest: { release: string; snapshot: string };
  versions: VersionEntry[];
};

/**
 * How a version was installed: it was already the current one,
 * it was in the store, or it was downloaded.
 */
type InstallResult = {
  version: string;
  from: "current" | "store" | "download";
};

/**
 * The server jars, one per version, each downloaded from Mojang once:
 *
 *   <directory>/versions/<version>/server.jar
 *   <directory>/versions/<version>/version.json
 *   <directory>/current-version
 *
 * A jar given in MC_DIR is used as it is instead, and an old server.jar
 * in the directory is used until a version is installed.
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

  private jarOf(version: string) {
    return path.join(this.storePath, version, "server.jar");
  }

  private infoOf(version: string) {
    return path.join(this.storePath, version, "version.json");
  }

  /**
   * The jar the server runs, undefined if there is none yet.
   */
  get file(): string | undefined {
    if (this.customJar) return this.customJar;
    const current = this.installed;
    if (current) return this.jarOf(current.version);
    return fs.existsSync(this.legacyJar) ? this.legacyJar : undefined;
  }

  get exists() {
    const file = this.file;
    return !!file && fs.existsSync(file);
  }

  /**
   * True if the jar is the owner's, not one of the store.
   */
  get isCustom() {
    return !!this.customJar || (!this.installed && this.exists);
  }

  /**
   * The current version of the store, undefined without one.
   */
  get installed(): InstalledJar | undefined {
    if (this.customJar) return undefined;
    try {
      const version = fs.readFileSync(this.currentFile, "utf8").trim();
      return this.cachedInfo(version);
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
      .map((version) => this.cachedInfo(version))
      .filter((info): info is InstalledJar => info !== undefined)
      .map((info) => ({
        ...info,
        size: fs.statSync(this.jarOf(info.version)).size,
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
      this.cachedInfo(id)?.releaseTime ?? (await this.find(id))?.releaseTime;
    const [a, b] = await Promise.all([time(first), time(second)]);
    return !!a && !!b && a < b;
  }

  /**
   * Install the latest release.
   */
  async update() {
    return this.install((await this.latest()).release);
  }

  /**
   * Make a version the current one, downloading it if not in the store.
   * A stored jar is checked first, a damaged one is downloaded again.
   */
  async install(id: string): Promise<InstallResult> {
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
      const wasCurrent = this.installed?.version === id;
      if (await this.verify(id)) {
        this.select(id);
        return { version: id, from: wasCurrent ? "current" : "store" };
      }

      await this.download(id);
      this.select(id);
      return { version: id, from: "download" };
    } finally {
      this.installing = undefined;
    }
  }

  /**
   * Remove a version from the store, but not the current one.
   */
  remove(id: string) {
    if (!this.cachedInfo(id)) throw new Error(`${id} is not in the store`);
    if (this.installed?.version === id) {
      throw new Error(`${id} is the current version, install another first`);
    }
    if (this.installing === id) {
      throw new Error(`${id} is being downloaded`);
    }
    fs.rmSync(path.join(this.storePath, id), { recursive: true, force: true });
  }

  /**
   * Make sure there is a jar to run: check the current version,
   * or download the latest release if there is no jar at all.
   */
  async ensure() {
    if (this.customJar) {
      if (!fs.existsSync(this.customJar)) {
        throw new Error(`The jar ${this.customJar} set in MC_DIR does not exist`);
      }
      return;
    }

    const current = this.installed;
    if (current) {
      // Downloaded again if damaged
      await this.install(current.version);
    } else if (!fs.existsSync(this.legacyJar)) {
      await this.update();
    }
  }

  /**
   * Move the server.jar installed by an older bot into the store.
   */
  private migrate() {
    const oldInfo = `${this.legacyJar}.version.json`;
    if (!fs.existsSync(this.legacyJar) || !fs.existsSync(oldInfo)) return;

    try {
      const info: InstalledJar = JSON.parse(fs.readFileSync(oldInfo, "utf8"));
      if (!this.cachedInfo(info.version)) {
        fs.mkdirSync(path.dirname(this.jarOf(info.version)), { recursive: true });
        fs.renameSync(this.legacyJar, this.jarOf(info.version));
        fs.writeFileSync(this.infoOf(info.version), JSON.stringify(info));
      } else {
        fs.rmSync(this.legacyJar);
      }
      fs.rmSync(oldInfo);
      if (!this.installed) this.select(info.version);
    } catch (error) {
      logger.warn(`Left ${this.legacyJar} as a jar of the owner: ${(error as Error).message}`);
    }
  }

  private select(id: string) {
    fs.mkdirSync(this.directory, { recursive: true });
    fs.writeFileSync(this.currentFile, id);
  }

  /**
   * The information of a stored version, undefined if it is not stored.
   */
  private cachedInfo(id: string): InstalledJar | undefined {
    if (!id || !fs.existsSync(this.jarOf(id))) return undefined;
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
    const info = this.cachedInfo(id);
    if (!info) return false;
    const hash = crypto.createHash("sha1");
    await pipeline(fs.createReadStream(this.jarOf(id)), hash);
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

    const jar = this.jarOf(id);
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

export { ServerJar, Fetch };
