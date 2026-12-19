import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const MANIFEST_URL =
  "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";

type Fetch = typeof fetch;

interface InstalledJar {
  version: string;
  sha1: string;
}

/**
 * The server jar file: downloads the latest release from Mojang,
 * checks it and remembers its version.
 */
class ServerJar {
  constructor(
    public readonly file: string,
    private readonly fetcher: Fetch = fetch
  ) {}

  /**
   * The file keeping the version of the jar, next to it.
   */
  private get infoFile() {
    return `${this.file}.version.json`;
  }

  get exists() {
    return fs.existsSync(this.file);
  }

  /**
   * The version installed by the bot, undefined for a jar put there by hand.
   */
  get installed(): InstalledJar | undefined {
    try {
      return JSON.parse(fs.readFileSync(this.infoFile, "utf8"));
    } catch {
      return undefined;
    }
  }

  /**
   * Download the latest release unless it is already installed.
   * @returns The version, and whether it was downloaded.
   */
  async update(): Promise<{ version: string; downloaded: boolean }> {
    const { version, url, sha1 } = await this.latest();
    if (this.exists && this.installed?.sha1 === sha1) {
      return { version, downloaded: false };
    }

    await this.download(url, sha1);
    fs.writeFileSync(this.infoFile, JSON.stringify({ version, sha1 }));
    return { version, downloaded: true };
  }

  /**
   * Download the latest release if there is no jar yet.
   */
  async ensure() {
    if (!this.exists) await this.update();
  }

  private async getJson(url: string): Promise<any> {
    const response = await this.fetcher(url);
    if (!response.ok) {
      throw new Error(`Cannot download ${url}: HTTP ${response.status}`);
    }
    return response.json();
  }

  /**
   * The download of the latest release server from the Mojang version list.
   */
  private async latest() {
    const manifest = await this.getJson(MANIFEST_URL);
    const version: string = manifest.latest?.release;
    const entry = manifest.versions?.find(
      (item: { id: string }) => item.id === version
    );
    if (!entry) throw new Error(`Cannot find the version ${version}`);

    const details = await this.getJson(entry.url);
    const server = details.downloads?.server;
    if (!server?.url || !server?.sha1) {
      throw new Error(`The version ${version} has no server download`);
    }
    return { version, url: server.url as string, sha1: server.sha1 as string };
  }

  /**
   * Download to a temporary file, check its hash, then replace the jar,
   * so a failed download never leaves a broken jar.
   */
  private async download(url: string, sha1: string) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const temporary = `${this.file}.download`;

    try {
      const response = await this.fetcher(url);
      if (!response.ok || !response.body) {
        throw new Error(`Cannot download the server: HTTP ${response.status}`);
      }

      const hash = crypto.createHash("sha1");
      const body = Readable.fromWeb(response.body as any);
      body.on("data", (chunk) => hash.update(chunk));
      await pipeline(body, fs.createWriteStream(temporary));

      const actual = hash.digest("hex");
      if (actual !== sha1) {
        throw new Error(
          `The downloaded server is damaged: SHA-1 ${actual} instead of ${sha1}`
        );
      }
      fs.renameSync(temporary, this.file);
    } finally {
      fs.rmSync(temporary, { force: true });
    }
  }
}

export { ServerJar, Fetch };
