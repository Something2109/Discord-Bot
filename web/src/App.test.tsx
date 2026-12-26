import { alerts, button, clear, click, draw, fill, settle, text } from "./testing";
import assert from "node:assert/strict";
import type { PanelState } from "../../src/utils/web/types";
import { App } from "./App";

const NAMES: Record<string, string> = { a: "Alpha", b: "Beta" };

/** The state of the bot, with a song named after the asked server. */
const stateOf = (guild: string | null): PanelState => ({
  guilds: Object.entries(NAMES).map(([id, name]) => ({ id, name, memberCount: 1, voice: [] })),
  minecraft: "",
  server: { running: false, custom: false, settings: [] },
  worlds: [],
  images: [],
  playlists: [],
  music: guild
    ? { connected: false, paused: false, looping: false, queue: [1, 2].map(songOf(NAMES[guild])) }
    : undefined,
});
const songOf = (name: string) => (n: number) => ({
  id: n,
  title: `${name} song ${n}`,
  url: `https://youtu.be/${name}${n}`,
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("App", () => {
  const realFetch = globalThis.fetch;
  let asked: { path: string; token: string }[];
  /** What the bot answers, changed by a test. */
  let reply: (url: URL) => Response | Promise<Response>;

  beforeEach(() => {
    asked = [];
    reply = (url) =>
      url.pathname === "/api/state" ? json(stateOf(url.searchParams.get("guild"))) : json({ result: "ok" });
    globalThis.fetch = async (path, init) => {
      const url = new URL(String(path), "http://localhost");
      asked.push({ path: String(path), token: (init?.headers as Record<string, string>).authorization });
      return reply(url);
    };
    window.history.replaceState(null, "", "/music");
    localStorage.setItem("panel-token", "secret");
    localStorage.setItem("panel-guild", "a");
  });
  afterEach(async () => {
    await clear();
    globalThis.fetch = realFetch;
  });

  const servers = () => document.querySelector<HTMLSelectElement>("header select")!;

  it("signs in with the token, sent only in a header", async () => {
    localStorage.clear();
    await draw(<App />);
    assert.equal(asked.length, 0);
    await fill(document.querySelector<HTMLInputElement>("input[name=token]")!, "typed");
    await click(button("Open"));
    await settle();
    assert.equal(localStorage.getItem("panel-token"), "typed");
    assert.equal(asked[0].token, "Bearer typed");
    assert.ok(asked.every(({ path }) => !path.includes("typed")));
  });

  it("asks for the token again when it is refused, with the reason", async () => {
    reply = () => json({ error: "Wrong token" }, 401);
    await draw(<App />);
    await settle();
    assert.deepEqual(alerts(), ["Wrong token"]);
    assert.ok(button("Open"));
  });

  it("shows the music of the chosen server", async () => {
    await draw(<App />);
    await settle();
    assert.match(text(), /Alpha song 1/);
    await fill(servers(), "b");
    await settle();
    assert.match(text(), /Beta song 1/);
    assert.doesNotMatch(text(), /Alpha song/);
    assert.equal(localStorage.getItem("panel-guild"), "b");
  });

  it("drops the late answer for the server shown before", async () => {
    await draw(<App />);
    await settle();
    let late = (_response: Response) => {};
    reply = (url) =>
      url.pathname === "/api/command"
        ? new Promise((resolve) => (late = resolve))
        : json(stateOf(url.searchParams.get("guild")));

    await click(button("🔀 Shuffle"));
    await fill(servers(), "b");
    await settle();
    late(json({ result: "Shuffled" }));
    await settle();
    assert.match(text(), /Beta song 1/);
    assert.doesNotMatch(text(), /Alpha song/);
  });

  it("drops an old state that comes after the one of the new server", async () => {
    let late = (_response: Response) => {};
    reply = (url) =>
      url.searchParams.get("guild") === "a" ? new Promise((resolve) => (late = resolve)) : json(stateOf("b"));
    await draw(<App />);
    // The servers cannot be chosen before a first state
    await settle();
    reply = (url) => json(stateOf(url.searchParams.get("guild")));
    late(json(stateOf("a")));
    await settle();

    reply = (url) =>
      url.searchParams.get("guild") === "a" ? new Promise((resolve) => (late = resolve)) : json(stateOf("b"));
    await fill(servers(), "b");
    await fill(servers(), "a");
    await fill(servers(), "b");
    await settle();
    late(json(stateOf("a")));
    await settle();
    assert.match(text(), /Beta song 1/);
  });

  it("leaves a server the bot is not in, so another can be chosen", async () => {
    localStorage.setItem("panel-guild", "gone");
    reply = (url) =>
      url.searchParams.get("guild") === "gone"
        ? json({ error: "The bot is not in this server" }, 404)
        : json(stateOf(url.searchParams.get("guild")));
    await draw(<App />);
    await settle();
    assert.deepEqual(alerts(), []);
    assert.equal(servers().value, "");
    await fill(servers(), "a");
    await settle();
    assert.match(text(), /Alpha song 1/);
  });

  it("says why it cannot load, keeping what it shows", async () => {
    await draw(<App />);
    await settle();
    reply = (url) =>
      url.pathname === "/api/state" ? json({ error: "Database is locked" }, 500) : json({ result: "ok" });
    await click(button("🔀 Shuffle"));
    await settle();
    assert.deepEqual(alerts(), ["Cannot load from the bot: Database is locked"]);
    assert.match(text(), /Alpha song 1/);
  });
});
