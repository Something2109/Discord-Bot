import assert from "node:assert/strict";
import { AddressInfo } from "node:net";
import { Server } from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ImageStore } from "../images/ImageStore";
import { createWebPanel, isLocalAddress } from "./WebPanel";

describe("WebPanel", () => {
  const TOKEN = "a-long-test-token";
  let server: Server;
  let base: string;
  const ran: [string, string | undefined][] = [];
  const audits: string[] = [];
  const failures: unknown[] = [];
  let values: string[] | undefined;
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "panel-"));

  before(async () => {
    const app = createWebPanel({
      token: TOKEN,
      log: (after) => ({ lines: [{ id: after + 1, text: "line" }], last: after + 1 }),
      versions: async () => ({ versions: [{ id: "1.21.4", type: "release", downloaded: { size: 50 } }] }),
      images: new ImageStore(folder),
      run: async (line, guildId, args) => {
        values = args;
        if (line === "discord") throw Object.assign(new Error("Missing Access to secret"), { status: 403 });
        if (line === "crash") throw new Error("ENOENT C:/secret/folder");
        ran.push([line, guildId]);
        return { description: `Ran ${line}`, buttons: [{ label: "Stop", command: "mc-server stop" }] };
      },
      state: async (guildId) => ({ guildId: guildId ?? null }),
      knowsGuild: (guildId) => guildId === "g1",
      audit: (message) => audits.push(message),
      fail: (error) => failures.push(error),
    });
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(() => {
    server.close();
    fs.rmSync(folder, { recursive: true, force: true });
  });
  beforeEach(() => {
    ran.length = 0;
    audits.length = 0;
  });

  const request = (path: string, options: { token?: string; body?: unknown } = {}) =>
    fetch(base + path, {
      method: options.body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        ...(options.token !== undefined ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });

  it("gives the versions only with the token", async () => {
    assert.equal((await request("/api/versions")).status, 401);
    const response = await request("/api/versions", { token: TOKEN });
    assert.deepEqual(await response.json(), {
      versions: [{ id: "1.21.4", type: "release", downloaded: { size: 50 } }],
    });
  });

  it("gives the server log only with the token", async () => {
    const response = await request("/api/log?after=4", { token: TOKEN });
    assert.deepEqual(await response.json(), { lines: [{ id: 5, text: "line" }], last: 5 });
    assert.equal((await request("/api/log", { token: "" })).status, 401);
  });

  it("uploads and shows an image only with the token", async () => {
    const upload = (name: string, token: string) =>
      fetch(`${base}/api/images?name=${encodeURIComponent(name)}`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/octet-stream" },
        body: PNG,
      });
    assert.equal((await upload("cat.png", TOKEN)).status, 200);
    assert.equal((await upload("../cat.png", TOKEN)).status, 400);
    const shown = await (await request("/api/images/cat.png", { token: TOKEN })).arrayBuffer();
    assert.equal(shown.byteLength, PNG.length);
    assert.equal((await request("/api/images/cat.png", { token: "" })).status, 401);
  });

  it("does not log a secret setting", async () => {
    const body = { line: "config set", args: ["web.token", "my-new-password"] };
    assert.equal((await request("/api/command", { token: TOKEN, body })).status, 200);
    assert.equal(audits.length, 1);
    assert.match(audits[0], /config set.*web\.token/);
    assert.doesNotMatch(audits[0], /my-new-password/);
  });

  it("logs a failed command and keeps its inner error from the page", async () => {
    failures.length = 0;
    const response = await request("/api/command", { token: TOKEN, body: { line: "crash" } });
    assert.equal(response.status, 500);
    const { error } = await response.json();
    assert.doesNotMatch(error, /secret/);
    assert.match(error, /log of the bot/);
    assert.match(String(failures[0]), /C:\/secret\/folder/);
  });

  it("logs an error of Discord too, which has a status like the one of a bad request", async () => {
    failures.length = 0;
    const response = await request("/api/command", { token: TOKEN, body: { line: "discord" } });
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /secret/);
    assert.equal(failures.length, 1);
  });

  it("tells the page about its own bad request, without logging it", async () => {
    failures.length = 0;
    const send = (body: string) =>
      fetch(`${base}/api/command`, {
        method: "POST",
        headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
        body,
      });
    assert.equal((await send("{not json")).status, 400);
    assert.equal((await send(JSON.stringify({ line: "x".repeat(200_000) }))).status, 413);
    assert.equal((await request("/api/images/%zz", { token: TOKEN })).status, 400);
    assert.deepEqual(failures, []);
  });

  it("says how to build a missing page, and not where it is", async () => {
    const { existsSync } = fs;
    failures.length = 0;
    fs.existsSync = () => false;
    try {
      const response = await request("/music");
      const text = await response.text();
      assert.equal(response.status, 503);
      assert.match(text, /npm run compile/);
      assert.doesNotMatch(text, /public|dist/);
      assert.equal(failures.length, 1);
    } finally {
      fs.existsSync = existsSync;
    }
  });

  it("takes values as long as the ones of Discord, like many words to bind", async () => {
    const words = Array.from({ length: 200 }, (_, i) => `từ khóa ${i}`).join(",");
    const run = (args: string[]) =>
      request("/api/command", { token: TOKEN, body: { line: "word-ranking bound add", args } });
    assert.equal((await run([words, "1,2"])).status, 200);
    assert.deepEqual(values, [words, "1,2"]);

    const refused = await run(["x".repeat(6001)]);
    assert.equal(refused.status, 400);
    assert.match((await refused.json()).error, /too long/);
  });

  it("only opens to the local network and Tailscale", () => {
    const local = [
      "127.0.0.1",
      "::1",
      "::ffff:192.168.1.20",
      "10.0.0.5",
      "172.20.1.1",
      "100.101.102.103",
      "fd7a:115c::1",
    ];
    for (const ip of local) assert.equal(isLocalAddress(ip), true, ip);
    for (const ip of ["8.8.8.8", "172.32.0.1", "100.128.0.1", "::ffff:1.1.1.1", "2001:4860::8888", ""])
      assert.equal(isLocalAddress(ip), false, ip);
  });

  it("serves the page with headers keeping other sites out", async () => {
    const response = await request("/");
    assert.equal(response.status, 200);
    assert.match(await response.text(), /<title>Bot panel<\/title>/);
    assert.match(response.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
    // The pictures of the songs
    const policy = response.headers.get("content-security-policy") ?? "";
    assert.match(policy, /img-src [^;]*https:\/\/i\.ytimg\.com/);
    assert.match(policy, /img-src [^;]*https:\/\/i1\.sndcdn\.com/);
    assert.equal(response.headers.get("x-powered-by"), null);
  });

  it("serves the page at the address of any of its pages, but not for an unknown API", async () => {
    const page = await request("/minecraft/worlds");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<title>Bot panel<\/title>/);
    assert.match(page.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);

    const api = await request("/api/unknown", { token: TOKEN });
    assert.equal(api.status, 404);
    assert.doesNotMatch(await api.text(), /Bot panel/);
  });

  it("refuses the API without the right token", async () => {
    assert.equal((await request("/api/state")).status, 401);
    assert.equal((await request("/api/state", { token: "wrong" })).status, 401);
    assert.deepEqual(await (await request("/api/state", { token: TOKEN })).json(), { guildId: null });
  });

  it("runs a command for a guild the bot is in, and tells who ran it", async () => {
    const response = await request("/api/command", { token: TOKEN, body: { line: "music skip", guild: "g1" } });
    const { result } = await response.json();
    assert.equal(result.description, "Ran music skip");
    assert.equal(result.buttons[0].command, "mc-server stop");
    assert.deepEqual(ran, [["music skip", "g1"]]);
    assert.match(audits[0], /127\.0\.0\.1 ran "music skip" in g1/);
  });

  it("refuses an unknown guild, an empty or too long command", async () => {
    const cases: [unknown, number][] = [
      [{ line: "music skip", guild: "other" }, 404],
      [{ line: "  " }, 400],
      [{ line: "x".repeat(6001) }, 400],
      [{ guild: "g1" }, 400],
    ];
    for (const [body, status] of cases) {
      assert.equal((await request("/api/command", { token: TOKEN, body })).status, status, JSON.stringify(body));
    }
    assert.equal((await request("/api/state?guild=other", { token: TOKEN })).status, 404);
    assert.deepEqual(ran, []);
  });

  it("makes an address wait after too many wrong tokens", async () => {
    for (let i = 0; i < 5; i++) await request("/api/state", { token: `bad${i}` });
    assert.equal((await request("/api/state", { token: TOKEN })).status, 429);
  });
});
