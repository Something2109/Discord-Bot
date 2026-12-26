import { alerts, answer, button, clear, click, drawIn, fakeBot, field, fill, settle, text } from "../../testing";
import assert from "node:assert/strict";
import type { ServerInfo, VersionList, WorldInfo } from "../../../../src/utils/web/types";
import type { Panel } from "../../api/panelContext";
import { ServerVersion } from "./ServerVersion";

const world = (id: string, change: Partial<WorldInfo> = {}): WorldInfo => ({
  id,
  guild: "g1",
  folder: id,
  name: id.toUpperCase(),
  description: "",
  version: "1.21.4",
  status: "ready",
  running: false,
  backups: [],
  ...change,
});
const stopped: ServerInfo = { running: false, custom: false, settings: [] };
const LIST: VersionList = {
  versions: [
    {
      id: "1.21.4",
      type: "release",
      released: "2024-12-03T10:00:00.000Z",
      downloaded: { size: 55 * 1024 * 1024, java: 21 },
    },
    { id: "24w14a", type: "snapshot" },
  ],
};

describe("ServerVersion", () => {
  afterEach(clear);

  const show = (panel: Partial<Panel>, worlds: WorldInfo[], server = stopped) =>
    drawIn({ versions: async () => LIST, ...panel }, <ServerVersion server={server} worlds={worlds} />);

  it("lists the versions, marking the one of the world", async () => {
    await show({}, [world("a")]);
    const rows = [...document.querySelectorAll("tbody tr")].map((item) => item.textContent);
    assert.deepEqual(rows, ["1.21.4In use2024-12-0355 MB · Java 21Use", "24w14a (snapshot)UnknownNoUse"]);
    assert.equal(button("Use 1.21.4").disabled, true);
    assert.equal(button("Use 24w14a").disabled, false);
  });

  it("puts the chosen world on a version, after a yes", async () => {
    const { sent, run } = fakeBot("Downloading 24w14a");
    await show({ run }, [world("a"), world("b")]);
    await fill(field<HTMLSelectElement>("World to change the version of"), "b");
    const asked = answer(false);
    await click(button("Use 24w14a"));
    assert.deepEqual(asked, ["Put B on Minecraft 24w14a?"]);
    assert.deepEqual(sent, []);
    answer(true);
    await click(button("Use 24w14a"));
    assert.match(text(), /Downloading 24w14a/);
    await fill(field("Version to install"), " 1.20.1 ");
    await click(button("Install"));
    await click(button("Update to latest"));
    await click(button("Check latest"));
    assert.deepEqual(sent, [
      ["mc-version install", "24w14a", "b"],
      ["mc-version install", "1.20.1", "b"],
      ["mc-version update", "b"],
      ["mc-version current", "b"],
    ]);
  });

  it("starts on the running world, whose version cannot change", async () => {
    await show({}, [world("a"), world("b", { running: true })], { ...stopped, running: true });
    assert.equal(field<HTMLSelectElement>("World to change the version of").value, "b");
    assert.match(text(), /Stop the server to change the version/);
    for (const name of ["Install", "Update to latest", "Use 24w14a"]) assert.equal(button(name).disabled, true, name);
    assert.equal(button("Check latest").disabled, false);

    // Another world can change meanwhile
    await fill(field<HTMLSelectElement>("World to change the version of"), "a");
    assert.equal(button("Use 24w14a").disabled, false);
  });

  it("changes nothing with a jar of the owner, during a download, or without a world", async () => {
    await show({}, [world("a")], { ...stopped, custom: true });
    assert.match(text(), /Your own jar, for every world.*change it in \.env/);
    assert.equal(button("Use 1.21.4").disabled, true);
    await show({}, [world("a")], { ...stopped, busy: "1.21.5" });
    assert.match(text(), /Downloading1\.21\.5/);
    assert.equal(button("Install").disabled, true);
    await show({}, []);
    assert.match(text(), /No world, create one/);
    assert.equal(button("Install").disabled, true);
  });

  it("loads the versions again once a download ends, not on every state", async () => {
    let asked = 0;
    const versions = async () => (asked++, LIST);
    await show({ versions }, [world("a")], { ...stopped, busy: "1.21.5" });
    await show({ versions }, [world("a")], { ...stopped, busy: "1.21.5" });
    assert.equal(asked, 1);
    await show({ versions }, [world("a")]);
    assert.equal(asked, 2);
  });

  it("says that the versions load, why they cannot, or that Mojang is out of reach", async () => {
    let fail = (_error: Error) => {};
    const versions = () => new Promise<VersionList>((_, reject) => (fail = reject));
    await show({ versions }, [world("a")]);
    assert.match(text(), /Loading the versions/);
    fail(new Error("Bot is gone"));
    await settle();
    assert.deepEqual(alerts(), ["Cannot load the versions: Bot is gone"]);
    await clear();
    await show({ versions: async () => ({ versions: [], error: "Cannot reach Mojang" }) }, [world("a")]);
    assert.deepEqual(alerts(), ["Cannot reach Mojang. Only the downloaded versions are listed."]);
    assert.match(text(), /No version downloaded/);
  });
});
