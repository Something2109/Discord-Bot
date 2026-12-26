import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { config } from "../../utils/Config";
import { buildRows } from "../../utils/command/Components";
import { tokenize } from "../../utils/command/Cli";
import type { ReplyMessage } from "../../utils/web/types";
import build from "./build";
import part from "./part";
import search from "./search";

const CPU = "0b0f1c1e-7f0a-4b6e-9d53-0d6c2f1f0a01";
const RAM = "0b0f1c1e-7f0a-4b6e-9d53-0d6c2f1f0a02";
const SHARE = "A".repeat(22);
const TOKEN = "abc.def";

const cpu = { id: CPU, part: "cpu", name: "Ryzen_5 5600", slug: "ryzen-5-5600", brand: "AMD", series: null };
const ram = { id: RAM, part: "ram", name: "Fury 16GB", slug: "fury", brand: null, series: null, capacity: 16 };

describe("pc", () => {
  let server: http.Server;
  let answers: Record<string, { status?: number; body?: unknown }>;
  let asked: string[];
  let posted: unknown;
  const store = config.store;

  const run = async (command: { run: unknown }, options: object, source = "discord") =>
    (await (command.run as (context: object) => unknown)({ source, options })) as ReplyMessage | string;
  const reply = async (command: { run: unknown }, options: object) => {
    const result = await run(command, options);
    assert.ok(typeof result !== "string", String(result));
    assert.doesNotThrow(() => buildRows(result as never).map((row) => row.toJSON()));
    return result;
  };
  const connect = (address?: string) => {
    config.store = { get: (name) => (name === "pc.api" ? address : undefined), set() {}, delete() {} };
  };

  beforeEach(async () => {
    answers = {};
    asked = [];
    posted = undefined;
    server = http.createServer(async (request, response) => {
      asked.push(request.url!);
      if (request.url === "/api/auth/csrf") {
        response.writeHead(204, { "set-cookie": `CSRF_Token=${TOKEN}; Path=/; Secure; SameSite=Lax` }).end();
        return;
      }
      let body = "";
      for await (const chunk of request) body += chunk;
      const { cookie, "x-csrf-token": header } = request.headers;
      const allowed = request.method === "GET" || (cookie === `CSRF_Token=${TOKEN}` && header === TOKEN);
      if (body) posted = JSON.parse(body);
      const answer = allowed
        ? answers[request.url!.split("?")[0].replace("/api", "")]
        : { status: 403, body: { message: "Invalid CSRF token." } };
      const { status = 200, body: value } = answer ?? { status: 404, body: { message: "Not here" } };
      response.writeHead(status, { "content-type": "application/json" });
      response.end(typeof value === "string" ? value : JSON.stringify(value));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    connect(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/`);
  });
  afterEach(async () => {
    config.store = store;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  it("tells when PC Builder is not set, turned off or not understood", async () => {
    answers["/part"] = { body: "<html>" };
    assert.match(String(await run(search, { name: "a" })), /does not understand/);
    answers["/part"] = { body: { list: [{ id: 1 }], total: 1 } };
    assert.match(String(await run(search, { name: "a" })), /does not understand/);
    answers["/part"] = { status: 502, body: "<html>" };
    assert.match(String(await run(search, { name: "a" })), /error 502/);
    connect("http://127.0.0.1:1/api");
    assert.match(String(await run(search, { name: "a" })), /does not answer/);
    connect();
    assert.match(String(await run(search, { name: "a" })), /set pc\.api/);
  });

  it("searches a product, with pages that keep the search", async () => {
    answers["/part/cpu"] = { body: { list: [{ ...cpu, socket: "AM4", tdp: 65, total_cores: null }], total: 21 } };
    const found = await reply(search, { name: 'Ryzen "5', product: "cpu", page: 2 });
    assert.equal(found.description, "21 found for Ryzen  5, page 2 of 3:");
    assert.deepEqual(found.fields, [{ name: "Ryzen\\_5 5600", value: "CPU · Socket: AM4 · TDP: 65 W" }]);
    assert.deepEqual(tokenize(found.buttons![1].command), ["pc", "search", "Ryzen  5", "cpu", "3"]);
    assert.deepEqual(found.select!.choices, [{ name: "Ryzen_5 5600 (CPU)", value: `cpu/${CPU}` }]);
    assert.match(asked[0], /\?q=Ryzen\+\+5&page=2&limit=10$/);
  });

  it("refuses a search that cannot work, and tells when there is nothing", async () => {
    answers["/part"] = { body: { list: [], total: 0 } };
    assert.match(String(await run(search, { name: "x".repeat(51) })), /at most 50/);
    assert.match(String(await run(search, { name: "a", product: "car" })), /no product car.*graphic_card/);
    assert.equal(asked.length, 0);
    assert.match(String(await run(search, { name: "nothing", product: "all" })), /No part has nothing/);
    assert.doesNotThrow(() => buildRows({
      description: "",
      buttons: [{ label: "a", command: `pc search "${"x".repeat(50)}" graphic_card 9999` }],
    }));
  });

  it("shows the known specifications of a part with their units", async () => {
    answers[`/part/cpu/${CPU}`] = {
      body: {
        ...cpu,
        url: "https://www.amd.com/x",
        brandRelation: { name: "AMD" },
        cpu_spec: { id: CPU, socket: "AM4", total_cores: 6, lithography: null },
        cpu_performance: null,
        cpu_core_config: [{ id: CPU, name: "Zen 3", count: 6, base_frequency: 3.5 }],
        cpu_memory: [],
      },
    };
    const shown = await reply(part, { part: `cpu/${CPU}` });
    assert.equal(shown.title, "Ryzen_5 5600");
    assert.equal(shown.url, "https://www.amd.com/x");
    assert.equal(shown.description, "CPU · AMD");
    assert.deepEqual(shown.fields, [
      { name: "CPU spec", value: "Socket: AM4\nTotal cores: 6" },
      { name: "CPU core config", value: "Name: Zen 3 · Count: 6 · Base frequency: 3.5 GHz" },
    ]);
    assert.equal(await run(part, { part: "cpu/none" }), "PC Builder: Not here");
  });

  it("finds a part by a name typed whole, and asks which one otherwise", async () => {
    answers["/part"] = { body: { list: [cpu, { ...cpu, id: RAM, name: "Ryzen_5 5600X" }], total: 2 } };
    answers[`/part/cpu/${CPU}`] = { body: cpu };
    assert.equal((await reply(part, { part: "ryzen_5 5600" })).title, "Ryzen_5 5600");
    const several = await reply(part, { part: "ryzen" });
    assert.match(several.description!, /^2 parts have ryzen/);
    assert.equal(several.select!.choices.length, 2);
  });

  it("suggests the parts while typing, or tells why it cannot", async () => {
    const suggest = (typed: string) => part.options![0].autocomplete!({ typed, source: "discord", given: {} });
    answers["/part"] = { body: { list: [cpu], total: 1 } };
    assert.deepEqual(await suggest("ryz"), [{ name: "Ryzen_5 5600 (CPU)", value: `cpu/${CPU}` }]);
    assert.deepEqual(await suggest(" "), []);
    connect();
    assert.match((await suggest("ryz"))[0].name, /not connected/);
  });

  const offer = (price: number, availability = true, link = "https://shop.example/a_(b)") => ({
    ...{ retailer: "shop", name: "x", price, link, availability, updatedAt: "2026-12-26T15:45:02.000Z" },
  });

  it("shows the prices of a part, and tells when there is none or they cannot be read", async () => {
    answers[`/part/cpu/${CPU}`] = { body: cpu };
    const fields = async (body: unknown, status = 200) => {
      answers["/retail/offers"] = { status, body };
      return (await reply(part, { part: `cpu/${CPU}` })).fields!;
    };
    assert.deepEqual(await fields({ [CPU]: [offer(3100000), offer(2000000, false)] }), [
      {
        name: "Prices",
        value:
          "[shop](https://shop.example/a_%28b%29): 3.100.000 ₫ · <t:1798299902:R>\n" +
          "[shop](https://shop.example/a_%28b%29): 2.000.000 ₫ · <t:1798299902:R> · out of stock or an old price",
      },
    ]);
    assert.match((await fields({}))[0].value, /No shop is known/);
    assert.match((await fields({ message: "Broken" }, 500))[0].value, /Broken/);
    assert.match((await fields({ [CPU]: [offer(1, true, "javascript:alert(1)")] }))[0].value, /does not understand/);
    assert.deepEqual(await fields({ message: "Cannot GET" }, 404), []);

    const long = Array.from({ length: 20 }, () => offer(1, true, `https://shop.example/${"x".repeat(200)}`));
    const { value } = (await fields({ [CPU]: long }))[0];
    assert.ok(value.length <= 800);
    for (const line of value.split("\n")) assert.match(line, /:R>$/);
  });

  describe("build", () => {
    beforeEach(() => {
      answers[`/saved-build/shared/${SHARE}`] = {
        body: { name: "Mine", updatedAt: "2026-12-26T15:37:24.000Z", details: { cpu, ram: [ram, ram] }, missing: 1 },
      };
    });

    it("shows the parts of a link and checks them", async () => {
      answers["/build/validate"] = {
        body: {
          issues: [
            { severity: "error", message: "PSU is required." },
            { severity: "warning", message: "RAM Speed is not specified." },
          ],
        },
      };
      const shown = await reply(build, { link: `https://evil.example/build/shared/${SHARE}?a=1` });
      assert.equal(shown.title, "Mine");
      assert.match(shown.description!, /^Changed <t:\d+:R>\n1 of its parts left the catalog/);
      assert.deepEqual(shown.fields, [
        { name: "CPU", value: "Ryzen\\_5 5600" },
        { name: "RAM", value: "2 × Fury 16GB" },
        { name: "❌ Problems (1)", value: "- PSU is required." },
        { name: "⚠️ Not sure (1)", value: "- RAM Speed is not specified." },
      ]);
      assert.equal(shown.select!.choices.length, 2);
      assert.deepEqual(posted, { cpu: CPU, ram: [RAM, RAM] });
    });

    it("adds up the cheapest shops in stock, and tells what the total leaves out", async () => {
      answers["/build/validate"] = { body: { issues: [] } };
      const price = async (offers: object, missing = 0) => {
        (answers[`/saved-build/shared/${SHARE}`].body as { missing: number }).missing = missing;
        answers["/retail/offers"] = { body: offers };
        return (await reply(build, { link: SHARE })).fields!;
      };
      const all = await price({ [CPU]: [offer(5), offer(3000000), offer(1, false)], [RAM]: [offer(1000)] });
      assert.equal(all[0].value, "Ryzen\\_5 5600 · 5 ₫");
      assert.equal(all[1].value, "2 × Fury 16GB · 1.000 ₫ each");
      assert.equal(all[2].name, "💰 2.005 ₫");
      assert.doesNotMatch(all[2].value, /higher/);
      assert.ok(asked.some((url) => url.endsWith(`/retail/offers?parts=${CPU},${RAM}`)));

      const some = await price({ [CPU]: [offer(5)], [RAM]: [offer(9, false)] }, 1);
      assert.equal(some[1].value, "2 × Fury 16GB");
      assert.equal(some[2].name, "💰 At least 5 ₫");
      assert.match(some[2].value, /3 of the parts have no price/);
      assert.equal((await price({}))[2].name, "💰 No price");
    });

    it("tells apart a build without problem and one not checked", async () => {
      answers["/build/validate"] = { body: { issues: [] } };
      assert.match((await reply(build, { link: SHARE })).fields![2].name, /No problem found/);
      answers["/build/validate"] = { status: 500, body: { message: "Internal server error" } };
      const unchecked = (await reply(build, { link: SHARE })).fields![2];
      assert.match(unchecked.name, /could not be checked/);
      assert.match(unchecked.value, /Internal server error/);
    });

    it("refuses what is not a shared build", async () => {
      for (const link of ["https://example.com", "short", `${SHARE}A`]) {
        assert.match(String(await run(build, { link })), /not the link/);
      }
      assert.equal(asked.length, 0);
    });
  });
});
