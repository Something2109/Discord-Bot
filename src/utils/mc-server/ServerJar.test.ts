import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Fetch, ServerJar } from "./ServerJar";

describe("ServerJar", () => {
  let root: string;
  let jarFile: string;
  let requests: string[];

  const jar = Buffer.from("fake server jar");
  const sha1 = (data: Buffer) =>
    crypto.createHash("sha1").update(data).digest("hex");

  /**
   * A fake of the Mojang servers, serving the given release.
   */
  function mojang(version: string, body: Buffer, hash = sha1(body)): Fetch {
    return (async (url: string) => {
      requests.push(String(url));
      if (String(url).endsWith("version_manifest_v2.json")) {
        return Response.json({
          latest: { release: version },
          versions: [{ id: version, url: `https://meta/${version}.json` }],
        });
      }
      if (String(url) === `https://meta/${version}.json`) {
        return Response.json({
          downloads: { server: { url: "https://jar/server.jar", sha1: hash } },
        });
      }
      if (String(url) === "https://jar/server.jar") return new Response(body);
      return new Response(null, { status: 404 });
    }) as Fetch;
  }

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "server-jar-"));
    jarFile = path.join(root, "server", "server.jar");
    requests = [];
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it("downloads the latest release and remembers its version", async () => {
    const result = await new ServerJar(jarFile, mojang("1.30", jar)).update();

    assert.deepEqual(result, { version: "1.30", downloaded: true });
    assert.deepEqual(fs.readFileSync(jarFile), jar);
    assert.deepEqual(new ServerJar(jarFile).installed, {
      version: "1.30",
      sha1: sha1(jar),
    });
  });

  it("does not download the release already installed", async () => {
    await new ServerJar(jarFile, mojang("1.30", jar)).update();
    requests = [];

    const result = await new ServerJar(jarFile, mojang("1.30", jar)).update();
    assert.deepEqual(result, { version: "1.30", downloaded: false });
    assert.ok(!requests.includes("https://jar/server.jar"));
  });

  it("keeps the old jar when the download is damaged", async () => {
    await new ServerJar(jarFile, mojang("1.30", jar)).update();

    const damaged = mojang(
      "1.31",
      Buffer.from("broken"),
      sha1(Buffer.from("the real 1.31 jar"))
    );
    await assert.rejects(
      new ServerJar(jarFile, damaged).update(),
      /damaged: SHA-1/
    );
    assert.deepEqual(fs.readFileSync(jarFile), jar);
    assert.equal(new ServerJar(jarFile).installed?.version, "1.30");
    assert.deepEqual(fs.readdirSync(path.dirname(jarFile)).sort(), [
      "server.jar",
      "server.jar.version.json",
    ]);
  });

  it("explains a failed request", async () => {
    const down = (async () => new Response(null, { status: 503 })) as Fetch;
    await assert.rejects(new ServerJar(jarFile, down).update(), /HTTP 503/);
    assert.ok(!fs.existsSync(jarFile));
  });

  it("only downloads a missing jar when ensuring it", async () => {
    fs.mkdirSync(path.dirname(jarFile), { recursive: true });
    fs.writeFileSync(jarFile, "my own jar");
    await new ServerJar(jarFile, mojang("1.30", jar)).ensure();
    assert.equal(fs.readFileSync(jarFile, "utf8"), "my own jar");
    assert.deepEqual(requests, []);
  });
});
