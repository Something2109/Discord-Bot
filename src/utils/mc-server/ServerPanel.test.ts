import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { setImmediate as tick } from "node:timers/promises";
import { ServerStatus } from "./Server";
import { ServerPanel, ServerState, buildServerPanel } from "./ServerPanel";

describe("buildServerPanel", () => {
  const state = (changes: Partial<ServerState>): ServerState => ({
    status: ServerStatus.Offline,
    world: "Survival",
    address: "mc.example.com",
    players: [],
    worlds: [
      { name: "Survival", value: "survival" },
      { name: "Creative", value: "creative" },
    ],
    ...changes,
  });
  const labels = (panel: ReturnType<typeof buildServerPanel>) =>
    panel.buttons?.map((button) => `${button.label}=${button.command}`);

  it("offers to start a world while offline", () => {
    const panel = buildServerPanel("Minecraft server", state({}));
    assert.deepEqual(labels(panel), [
      "▶ Start=mc-server start",
      "🔄 Refresh=mc-server status",
    ]);
    assert.equal(panel.select?.command, "mc-server start");
    assert.deepEqual(panel.select?.choices.map((choice) => choice.value), [
      "survival",
      "creative",
    ]);
    assert.equal(panel.fields?.[0].value, "⚫ Offline");
  });

  it("offers to stop while online and lists the players", () => {
    const panel = buildServerPanel(
      "Minecraft server",
      state({
        status: ServerStatus.Online,
        players: [{ name: "Steve", time: new Date(2026, 0, 1, 10, 30) }],
      })
    );
    assert.deepEqual(labels(panel), [
      "⏹ Stop=mc-server stop",
      "🔄 Refresh=mc-server status",
    ]);
    assert.equal(panel.select, undefined);
    assert.equal(panel.fields?.[3].name, "Players (1)");
    assert.match(panel.fields?.[3].value ?? "", /^Steve, joined /);
  });

  it("only offers to refresh while starting or stopping", () => {
    for (const status of [ServerStatus.Starting, ServerStatus.Stopping]) {
      const panel = buildServerPanel("", state({ status }));
      assert.deepEqual(labels(panel), ["🔄 Refresh=mc-server status"]);
      assert.equal(panel.select, undefined);
    }
  });

  it("explains a missing world, address and players", () => {
    const panel = buildServerPanel("", state({ world: undefined, address: undefined, worlds: [] }));
    assert.deepEqual(
      panel.fields?.slice(1).map((field) => field.value),
      ["No world is available now", "No address set, ask the bot owner", "Nobody"]
    );
    assert.equal(panel.select, undefined);
  });
});

describe("ServerPanel", () => {
  class FakeServer extends EventEmitter {
    state = ServerStatus.Online;
    world = "survival";
    address = undefined;
    playerList = [];
    status = async () => this.state;
  }
  const worlds = {
    get: () => undefined,
    list: (guildId?: string) =>
      [
        { name: "Survival", folder: "survival", status: "ready", guild: "g1" },
        { name: "Creative", folder: "creative", status: "ready", guild: "g2" },
        { name: "Gone", folder: "gone", status: "missing", guild: "g1" },
      ].filter((world) => guildId === undefined || world.guild === guildId),
  };

  let server: FakeServer;
  let panel: ServerPanel;
  let edits: Record<string, any[]>;

  /** Send a panel in the channel, like a command does. */
  async function send(channelId: string, guildId: string, edit?: () => Promise<void>) {
    const reply = await panel.reply("", { source: "discord", guildId });
    edits[channelId] = [];
    reply.onSent?.({
      channelId,
      edit: edit ?? (async (message: any) => edits[channelId].push(message)),
    } as any);
  }

  beforeEach(() => {
    server = new FakeServer();
    panel = new ServerPanel(server as any, worlds as any, "Minecraft Server");
    edits = {};
  });

  it("keeps the panel of each channel up to date, with the worlds of its guild", async () => {
    await send("c1", "g1");
    await send("c2", "g2");
    server.state = ServerStatus.Offline;
    server.emit("change");
    await panel.settled();

    for (const [channel, world] of [["c1", "survival"], ["c2", "creative"]]) {
      assert.equal(edits[channel].length, 1);
      assert.equal(edits[channel][0].embeds[0].fields[0].value, "⚫ Offline");
      const text = JSON.stringify(edits[channel][0].components);
      assert.ok(text.includes(world), channel);
      assert.ok(!text.includes("gone"), channel);
    }
  });

  it("stops updating a panel it cannot edit, not the others", async () => {
    let tries = 0;
    await send("c1", "g1", async () => {
      tries++;
      throw new Error("Unknown Message");
    });
    await send("c2", "g2");
    server.emit("change");
    await panel.settled();
    server.emit("change");
    await panel.settled();
    await tick();

    assert.equal(tries, 1);
    assert.equal(edits.c2.length, 2);
  });
});
