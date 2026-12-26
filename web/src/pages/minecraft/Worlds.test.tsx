import { alerts, answer, button, clear, click, drawIn, fakeBot, field, fill, text } from "../../testing";
import assert from "node:assert/strict";
import type { GuildInfo, WorldInfo } from "../../../../src/utils/web/types";
import type { Panel } from "../../api/panelContext";
import { Worlds } from "./Worlds";

const guild = (id: string, name: string): GuildInfo => ({ id, name, memberCount: 1, voice: [] });
const guilds = [guild("g1", "Alpha"), guild("g2", "Beta"), guild("g3", "Gamma")];
const world = (change: Partial<WorldInfo> = {}): WorldInfo => ({
  id: "g1/survival",
  guild: "g1",
  folder: "survival",
  name: "Survival",
  description: "With friends",
  version: "1.21.4",
  status: "ready",
  modified: "2026-01-05T10:00:00.000Z",
  running: false,
  backups: [
    { id: "b2", time: "2026-01-05T09:00:00.000Z", auto: true },
    { id: "b1", time: "2026-01-04T09:00:00.000Z", auto: false },
  ],
  ...change,
});
const NAME = "Name of g1/survival";
const DESCRIPTION = "Description of g1/survival";

describe("Worlds", () => {
  afterEach(clear);

  const show = (panel: Partial<Panel>, worlds: WorldInfo[], serverRunning = false) =>
    drawIn(panel, <Worlds worlds={worlds} guilds={guilds} serverRunning={serverRunning} />);
  /** Show a world with its forms open. */
  const manage = async (panel: Partial<Panel>, item = world()) => {
    await show(panel, [item], item.running);
    await click(button("Manage"));
  };

  it("lists the worlds with their server, version and problem", async () => {
    const lost = world({ id: "old", guild: "", folder: "old", name: "Old", description: "", version: undefined });
    const broken = { ...lost, status: "new", modified: undefined, fileError: "Unexpected token" } as const;
    await show({}, [world({ running: true }), broken], true);
    const [first, second] = [...document.querySelectorAll("tbody tr")].map((item) => item.textContent!);
    assert.match(first, /SurvivalRunningWith friendsAlpha1\.21\.4/);
    assert.match(second, /Oldold.*Not in a server.*At its first start.*New, generated on the first start/);
    assert.deepEqual(alerts(), ["Broken bot-world.json: Unexpected token"]);
    await show({}, []);
    assert.match(text(), /No world\./);
  });

  it("starts and backs up a world", async () => {
    const { sent, run } = fakeBot("Starting Survival");
    await show({ run }, [world()]);
    await click(button("Start"));
    assert.match(text(), /Starting Survival/);
    await click(button("Back up"));
    assert.deepEqual(sent, [["mc-server start", "g1/survival"], ["world backup", "g1/survival"]]);
  });

  it("starts none while the server runs, and backs up none that is not generated", async () => {
    await show({}, [world({ status: "new" })], true);
    assert.ok(button("Start").disabled && button("Back up").disabled);
  });

  it("saves only what changed", async () => {
    const { sent, run } = fakeBot();
    await manage({ run });
    assert.equal(button("Save").disabled, true);
    await fill(field(NAME), " Hardcore ");
    await click(button("Save"));
    await fill(field(NAME), "Survival");
    await fill(field(DESCRIPTION), "Alone");
    await click(button("Save"));
    assert.deepEqual(sent, [["world rename", "g1/survival", "Hardcore"], ["world describe", "g1/survival", "Alone"]]);
  });

  it("removes the description when it is emptied, but takes no empty name", async () => {
    const { sent, run } = fakeBot();
    await manage({ run });
    await fill(field(DESCRIPTION), " ");
    await click(button("Save"));
    assert.deepEqual(sent, [["world describe", "g1/survival", "none"]]);
    await fill(field(NAME), " ");
    assert.equal(button("Save").disabled, true);
  });

  it("shows the replies to both changes, so a refused one is seen", async () => {
    const { sent, run } = fakeBot("The description is too long", "Renamed Survival to Hardcore");
    await manage({ run });
    await fill(field(DESCRIPTION), "Long");
    await fill(field(NAME), "Hardcore");
    await click(button("Save"));
    assert.equal(sent.length, 2);
    const reply = document.querySelector("[role=status]")!.textContent;
    assert.equal(reply, "The description is too long\nRenamed Survival to Hardcore");
  });

  it("still sends the second change when the first fails", async () => {
    const { run } = fakeBot(new Error("The bot is busy"), "Renamed Survival to Hardcore");
    await manage({ run });
    await fill(field(DESCRIPTION), "Long");
    await fill(field(NAME), "Hardcore");
    await click(button("Save"));
    const reply = document.querySelector("[role=status]")!.textContent;
    assert.equal(reply, "world describe: The bot is busy\nRenamed Survival to Hardcore");
    assert.equal(field(NAME).disabled, false);
  });

  it("keeps the forms open and what is typed when the state loads again", async () => {
    await manage({});
    await fill(field(NAME), "Hard");
    await show({}, [world()]);
    assert.equal(field(NAME).value, "Hard");
    await click(button("Close"));
    assert.equal(document.querySelector(`[aria-label="${NAME}"]`), null);
  });

  it("restores the newest backup, or the chosen one, after a yes", async () => {
    const { sent, run } = fakeBot();
    await manage({ run });
    const asked = answer(false);
    await click(button("Restore"));
    assert.match(asked[0], /^Replace Survival by its backup of .*moved to the trash/);
    assert.deepEqual(sent, []);
    answer(true);
    await click(button("Restore"));
    await fill(field<HTMLSelectElement>("Backup of g1/survival"), "b1");
    await click(button("Restore"));
    assert.deepEqual(sent, [["world restore", "g1/survival", "b2"], ["world restore", "g1/survival", "b1"]]);
  });

  it("restores the newest once the chosen backup is pruned", async () => {
    const { sent, run } = fakeBot();
    await manage({ run });
    await fill(field<HTMLSelectElement>("Backup of g1/survival"), "b1");
    await show({ run }, [world({ backups: world().backups.slice(0, 1) })]);
    answer(true);
    await click(button("Restore"));
    assert.deepEqual(sent, [["world restore", "g1/survival", "b2"]]);
  });

  it("restores nothing over a running world, and says when there is no backup", async () => {
    await manage({}, world({ running: true }));
    assert.equal(button("Restore").disabled, true);
    await clear();
    await manage({}, world({ backups: [] }));
    assert.match(text(), /No backup yet/);
  });

  it("moves a world to another server than its own, after a yes", async () => {
    const { sent, run } = fakeBot();
    await manage({ run });
    const target = field<HTMLSelectElement>("Server to move g1/survival to");
    assert.deepEqual([...target.options].map((item) => item.textContent), ["Beta", "Gamma"]);
    await fill(target, "g3");
    const asked = answer(false);
    await click(button("Move"));
    assert.deepEqual(asked, ["Move Survival and its backups to Gamma?"]);
    assert.deepEqual(sent, []);
    answer(true);
    await click(button("Move"));
    assert.deepEqual(sent, [["world move", "g1/survival", "g3"]]);
  });
});
