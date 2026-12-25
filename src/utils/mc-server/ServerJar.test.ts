import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Fetch, ServerJar } from "./ServerJar";

const sha1 = (data: Buffer) =>
  crypto.createHash("sha1").update(data).digest("hex");

interface FakeVersion {
  id: string;
  type?: string;
  date: string;
  jar?: Buffer;
  /** The hash Mojang announces, the one of the jar by default. */
  sha1?: string;
  java?: number;
}

describe("ServerJar", () => {
  let root: string;
  let dir: string;
  let requests: string[];

  /**
   * A fake of the Mojang servers with the given versions, newest first.
   */
  function mojang(versions: FakeVersion[]): Fetch {
    const releases = versions.filter((v) => (v.type ?? "release") === "release");
    const snapshots = versions.filter((v) => v.type === "snapshot");
    return (async (input: string) => {
      const url = String(input);
      requests.push(url);
      if (url.endsWith("version_manifest_v2.json")) {
        return Response.json({
          latest: {
            release: releases[0]?.id,
            snapshot: snapshots[0]?.id ?? releases[0]?.id,
          },
          versions: versions.map((v) => ({
            id: v.id,
            type: v.type ?? "release",
            url: `https://meta/${v.id}.json`,
            releaseTime: `${v.date}T10:00:00+00:00`,
          })),
        });
      }
      const meta = versions.find((v) => url === `https://meta/${v.id}.json`);
      if (meta) {
        return Response.json({
          javaVersion: meta.java ? { majorVersion: meta.java } : undefined,
          downloads: meta.jar
            ? {
                server: {
                  url: `https://jar/${meta.id}.jar`,
                  sha1: meta.sha1 ?? sha1(meta.jar),
                },
              }
            : {},
        });
      }
      const jar = versions.find((v) => url === `https://jar/${v.id}.jar`);
      if (jar?.jar) return new Response(new Uint8Array(jar.jar));
      return new Response(null, { status: 404 });
    }) as Fetch;
  }

  const v130 = { id: "1.30", date: "2026-06-01", jar: Buffer.from("jar 1.30"), java: 25 };
  const v129 = { id: "1.29", date: "2026-01-01", jar: Buffer.from("jar 1.29"), java: 21 };
  const snap = { id: "26w51a", type: "snapshot", date: "2026-12-10", jar: Buffer.from("snapshot") };
  const old = { id: "b1.7.3", type: "old_beta", date: "2011-07-08" };
  const all = [snap, v130, v129, old];

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "server-jar-"));
    dir = path.join(root, "server");
    requests = [];
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  const store = (fetcher = mojang(all)) => new ServerJar(dir, fetcher);
  const jarDownloads = () => requests.filter((url) => url.startsWith("https://jar/"));
  const stored = (version: string) =>
    path.join(dir, "versions", version, "server.jar");

  it("downloads a version into the store", async () => {
    const jar = store();
    assert.deepEqual(await jar.ensure("1.30"), { version: "1.30", from: "download" });

    assert.equal(jar.fileOf("1.30"), stored("1.30"));
    assert.deepEqual(fs.readFileSync(stored("1.30")), v130.jar);
    const info = store().info("1.30")!;
    assert.equal(info.sha1, sha1(v130.jar));
    assert.equal(info.java, 25);
    assert.equal(info.releaseTime, "2026-06-01T10:00:00+00:00");
  });

  it("downloads each version once", async () => {
    const jar = store();
    assert.equal((await jar.ensure("1.29")).from, "download");
    assert.equal((await jar.ensure("1.30")).from, "download");
    assert.deepEqual(await jar.ensure("1.29"), { version: "1.29", from: "store" });
    assert.equal(jarDownloads().length, 2);
    assert.deepEqual(
      jar.cached.map((info) => info.version).sort(),
      ["1.29", "1.30"]
    );
  });

  it("uses a stored version without Mojang", async () => {
    await store().ensure("1.29");
    await store().ensure("1.30");

    const jar = new ServerJar(dir, offline);
    assert.equal((await jar.ensure("1.29")).from, "store");
    assert.equal(await jar.isOlder("1.29", "1.30"), true);
  });

  it("downloads again a stored jar that was damaged", async () => {
    const jar = store();
    await jar.ensure("1.30");
    fs.writeFileSync(stored("1.30"), "changed by hand");

    assert.equal((await jar.ensure("1.30")).from, "download");
    assert.deepEqual(fs.readFileSync(stored("1.30")), v130.jar);
    assert.equal(jarDownloads().length, 2);
  });

  it("stores snapshots and explains the versions it cannot store", async () => {
    const jar = store();
    await jar.ensure("26w51a");
    assert.equal(jar.info("26w51a")?.type, "snapshot");

    await assert.rejects(jar.ensure("9.99"), /There is no version 9.99/);
    await assert.rejects(jar.ensure("b1.7.3"), /has no server download/);
    assert.equal(jar.busy, undefined);
    assert.ok(!fs.existsSync(path.join(dir, "versions", "b1.7.3")));
  });

  it("keeps nothing of a damaged download", async () => {
    await store().ensure("1.29");

    const damaged = mojang([{ ...v130, sha1: sha1(Buffer.from("real")) }]);
    await assert.rejects(store(damaged).ensure("1.30"), /damaged: SHA-1/);
    assert.ok(store().info("1.29"));
    assert.ok(!fs.existsSync(path.join(dir, "versions", "1.30")));
  });

  it("removes a stored version, but not the one the server runs", async () => {
    const jar = store();
    await jar.ensure("1.29");
    await jar.ensure("1.30");

    assert.throws(() => jar.remove("1.30", "1.30"), /the server runs it/);
    assert.throws(() => jar.remove("9.99"), /not in the store/);
    jar.remove("1.29", "1.30");
    assert.deepEqual(jar.cached.map((info) => info.version), ["1.30"]);

    assert.equal((await jar.ensure("1.29")).from, "download");
  });

  it("refuses to remove a version being downloaded", async () => {
    const jar = store();
    await jar.ensure("1.29");
    const checking = jar.ensure("1.29");
    assert.throws(() => jar.remove("1.29"), /being downloaded/);
    await checking;
  });

  it("moves the server.jar of an older bot into the store", () => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "server.jar"), v129.jar);
    fs.writeFileSync(
      path.join(dir, "server.jar.version.json"),
      JSON.stringify({ version: "1.29", sha1: sha1(v129.jar), java: 21 })
    );

    const jar = store();
    assert.equal(jar.info("1.29")?.java, 21);
    // The mover gives this version to the old worlds
    assert.equal(jar.legacyVersion(), "1.29");
    assert.deepEqual(fs.readdirSync(dir).sort(), ["current-version", "versions"]);
  });

  it("leaves a server.jar put there by hand", () => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "server.jar"), "my own jar");

    const jar = store();
    assert.equal(jar.isCustom, false);
    assert.equal(jar.legacyJarLeft, path.join(dir, "server.jar"));
    assert.deepEqual(requests, []);
    assert.equal(fs.readFileSync(path.join(dir, "server.jar"), "utf8"), "my own jar");
  });

  it("never changes a jar given in MC_DIR", async () => {
    const own = path.join(root, "paper.jar");
    const jar = new ServerJar(dir, mojang(all), own);

    assert.equal(jar.isCustom, true);
    assert.equal(jar.customJar, own);
    await assert.rejects(jar.ensure("1.30"), /does not change/);
    assert.deepEqual(requests, []);
  });

  it("lists the releases, or every version, newest first", async () => {
    const jar = store();
    assert.deepEqual((await jar.versions()).map((v) => v.id), ["1.30", "1.29"]);
    assert.deepEqual(
      (await jar.versions(true)).map((v) => v.id),
      ["26w51a", "1.30", "1.29", "b1.7.3"]
    );
    assert.deepEqual(await jar.latest(), { release: "1.30", snapshot: "26w51a" });
  });

  it("keeps the version list for a while", async () => {
    const jar = store();
    await jar.versions();
    await jar.latest();
    await jar.find("1.29");
    assert.equal(
      requests.filter((url) => url.endsWith("version_manifest_v2.json")).length,
      1
    );
  });

  it("uses the old version list when Mojang cannot be reached", async () => {
    let down = false;
    const online = mojang(all);
    const jar = store((async (input: string) => {
      if (down) throw new Error("fetch failed");
      return online(input);
    }) as Fetch);
    await jar.versions();

    // The list is too old, but Mojang is down
    down = true;
    const now = Date.now;
    Date.now = () => now() + 60 * 60 * 1000;
    try {
      assert.equal((await jar.latest()).release, "1.30");
    } finally {
      Date.now = now;
    }
    const failing = (async () => Promise.reject(new Error("fetch failed"))) as Fetch;
    await assert.rejects(store(failing).versions(), /fetch failed/);
  });

  it("compares versions by their release date", async () => {
    const jar = store();
    assert.equal(await jar.isOlder("1.29", "1.30"), true);
    assert.equal(await jar.isOlder("26w51a", "1.30"), false);
    assert.equal(await jar.isOlder("9.99", "1.30"), false);
  });

  it("explains a failed request", async () => {
    const down = (async () => new Response(null, { status: 503 })) as Fetch;
    await assert.rejects(store(down).ensure("1.30"), /HTTP 503/);
    assert.equal(store().info("1.30"), undefined);
  });

  const offline = (async () => {
    throw new Error("no network");
  }) as unknown as Fetch;

  it("stores a version without making it the current one", async () => {
    const jar = store();
    assert.deepEqual(await jar.ensure("1.29"), { version: "1.29", from: "download" });
    assert.equal(jar.info("1.29")?.java, 21);
    assert.equal(jar.fileOf("1.29"), stored("1.29"));
    assert.equal(jar.legacyVersion(), undefined);
    assert.ok(!fs.existsSync(path.join(dir, "current-version")));
  });

  it("checks a stored jar without asking Mojang", async () => {
    await store().ensure("1.30");
    requests = [];

    assert.deepEqual(await new ServerJar(dir, offline).ensure("1.30"), { version: "1.30", from: "store" });
    assert.deepEqual(requests, []);
  });

  it("refuses to store two versions at the same time", async () => {
    const jar = store();
    const first = jar.ensure("1.30");
    assert.equal(jar.busy, "1.30");
    await assert.rejects(jar.ensure("1.29"), /1.30 is being downloaded/);
    assert.deepEqual(await first, { version: "1.30", from: "download" });
    assert.equal(jar.busy, undefined);
    assert.equal(jar.info("1.29"), undefined);
    assert.deepEqual(jarDownloads(), ["https://jar/1.30.jar"]);
  });

  it("gives the latest release of Mojang as the newest", async () => {
    assert.equal(await store().newestRelease(), "1.30");
  });

  it("gives the newest stored version when Mojang cannot be reached", async () => {
    // Downloaded newest first, so only the release time can tell them apart
    await store().ensure("1.30");
    await store().ensure("1.29");

    assert.equal(await new ServerJar(dir, offline).newestRelease(), "1.30");
  });

  it("never gives a stored snapshot as the newest release", async () => {
    await store().ensure("1.29");
    await store().ensure("26w51a");
    assert.equal(store().info("26w51a")?.type, "snapshot");

    assert.equal(await new ServerJar(dir, offline).newestRelease(), "1.29");
  });

  it("takes a stored version without a type as a release", async () => {
    await store().ensure("1.30");
    const file = path.join(dir, "versions", "1.30", "version.json");
    const { type, ...older } = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(type, "release");
    fs.writeFileSync(file, JSON.stringify(older));

    assert.equal(await new ServerJar(dir, offline).newestRelease(), "1.30");
  });

  it("refuses a version name that could leave the store", async () => {
    const jar = store();
    for (const id of ["../x", "..", "a/b", "a\\b", "", ".hidden", "x".repeat(65)]) {
      assert.equal(jar.info(id), undefined);
      assert.throws(() => jar.fileOf(id), /not a version name/);
      await assert.rejects(jar.ensure(id), /not a version name/);
      assert.throws(() => jar.remove(id), /not in the store/);
    }
    assert.deepEqual(requests, []);
  });

  it("ignores a current-version file that could leave the store", async () => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "current-version"), "../../x");
    const jar = store();
    assert.equal(jar.legacyVersion(), undefined);
  });

  it("explains that there is no version without Mojang nor download", async () => {
    await assert.rejects(new ServerJar(dir, offline).newestRelease(), /no version is downloaded/);
  });

  it("removes a version that no world records", async () => {
    const jar = store();
    await jar.ensure("1.29");
    jar.remove("1.29");
    assert.equal(jar.info("1.29"), undefined);
    assert.ok(!fs.existsSync(path.join(dir, "versions", "1.29")));
  });

  it("reads the version chosen by an older bot", () => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "current-version"), "1.29\n");
    assert.equal(store().legacyVersion(), "1.29");
  });
});
