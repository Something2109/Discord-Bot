import assert from "node:assert/strict";
import { ServerStatus } from "../../utils/mc-server/Server";
import { buildServerPanel, ServerState } from "./_panel";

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
