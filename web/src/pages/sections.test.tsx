import { alerts, answer, button, clear, click, drawIn, field, fill, settle, text } from "../testing";
import assert from "node:assert/strict";
import type { LogChunk, MusicInfo, PanelResult, SettingInfo } from "../../../src/utils/web/types";
import { CommandBox } from "./CommandBox";
import { Minecraft } from "./minecraft/Minecraft";
import { Music } from "./music/Music";
import { Players } from "./minecraft/Players";
import { ServerLog } from "./minecraft/ServerLog";
import { Settings } from "./minecraft/Settings";
import { Whitelist } from "./minecraft/Whitelist";

describe("sections of the panel", () => {
  let sent: string[][];
  let result: PanelResult | Error;
  const run = async (line: string, args: string[]) => {
    sent.push([line, ...args]);
    if (result instanceof Error) throw result;
    return result;
  };

  beforeEach(() => {
    sent = [];
    result = "Done";
  });
  afterEach(clear);

  describe("Whitelist", () => {
    const whitelist = { enabled: true, players: ["Alex", "Steve"] };

    it("adds a player, and shows the reply of the bot", async () => {
      result = "Steve_2 can join";
      await drawIn({ run }, <Whitelist whitelist={whitelist} running />);
      await fill(field("Player to add"), " Steve_2 ");
      await click(button("Add"));
      assert.deepEqual(sent, [["mc-whitelist add", "Steve_2"]]);
      assert.equal(field("Player to add").value, "");
      assert.match(text(), /Steve_2 can join/);
    });

    it("keeps the typed player when the command failed", async () => {
      result = new Error("The bot is stopping");
      await drawIn({ run }, <Whitelist whitelist={whitelist} running />);
      await fill(field("Player to add"), "Steve_2");
      await click(button("Add"));
      assert.match(text(), /The bot is stopping/);
      assert.equal(field("Player to add").value, "Steve_2");
    });

    it("turns off only after a yes", async () => {
      await drawIn({ run }, <Whitelist whitelist={whitelist} running />);
      const asked = answer(false);
      await click(button("Turn off"));
      assert.equal(asked.length, 1);
      assert.deepEqual(sent, []);
      answer(true);
      await click(button("Turn off"));
      assert.deepEqual(sent, [["mc-whitelist off"]]);
    });

    it("is locked while the server is stopped, and says why the players are missing", async () => {
      const broken = { enabled: true, players: [], error: "whitelist.json is broken" };
      await drawIn({ run }, <Whitelist whitelist={broken} running={false} />);
      assert.ok(button("Add").disabled && button("Turn off").disabled);
      assert.deepEqual(alerts(), ["whitelist.json is broken"]);
      await drawIn({ run }, <Whitelist running />);
      assert.match(text(), /Choose a server/);
    });
  });

  describe("Minecraft", () => {
    it("keeps the reply of a button that changed the server, until the next change", async () => {
      const buttons = [{ label: "Start", command: "mc-server start" }];
      const status = (description: string) => ({ description, buttons });
      const start = async () => {
        // The state loads again before the reply is given
        await drawIn({ run: start }, <Minecraft state={status("Starting")} />);
        return "The server is on its way";
      };
      await drawIn({ run: start }, <Minecraft state={status("Offline")} />);
      await click(button("Start"));
      assert.match(text(), /The server is on its way/);
      await drawIn({ run: start }, <Minecraft state={status("Online")} />);
      assert.match(text(), /Online/);
      assert.doesNotMatch(text(), /on its way/);
    });
  });

  describe("CommandBox", () => {
    const type = async (line: string) => {
      await fill(field("Command"), line);
      await click(button("Run"));
    };

    it("shows why a command failed, and takes the next one", async () => {
      result = new Error("The bot is stopping");
      await drawIn({ run }, <CommandBox />);
      await type("world list");
      assert.match(text(), /world list: The bot is stopping/);
      assert.equal(button("Run").disabled, false);
    });

    it("takes no other command while one runs", async () => {
      let done = (_result: PanelResult) => {};
      await drawIn({ run: () => new Promise((resolve) => (done = resolve)) }, <CommandBox />);
      await type("world list");
      assert.equal(button("Run").disabled, true);
      done("ok");
      await settle();
      assert.equal(button("Run").disabled, false);
    });

    it("runs the buttons and the menu of a reply, a danger one after a yes", async () => {
      result = {
        description: "Pick",
        buttons: [{ label: "Delete it", command: "world delete w", style: "danger" }],
        select: {
          placeholder: "A playlist",
          command: "music playlist play",
          choices: [{ name: "My mix", value: "My mix" }],
        },
      };
      await drawIn({ run }, <CommandBox />);
      await type("x");
      answer(false);
      await click(button("Delete it"));
      await fill(field<HTMLSelectElement>("A playlist"), "My mix");
      answer(true);
      await click(button("Delete it"));
      assert.deepEqual(sent.slice(1), [['music playlist play "My mix"'], ["world delete w"]]);
    });
  });

  describe("Settings", () => {
    const setting = (change: Partial<SettingInfo>): SettingInfo => ({
      name: "mc.timeout",
      description: "Minutes",
      value: "10",
      source: "env",
      live: true,
      consoleOnly: false,
      ...change,
    });

    it("saves a changed value, and resets one set here", async () => {
      await drawIn({ run }, <Settings settings={[setting({})]} />);
      assert.equal(button("Save").disabled, true);
      await fill(field("mc.timeout"), "20");
      await click(button("Save"));
      await drawIn({ run }, <Settings settings={[setting({ value: "20", source: "set" })]} />);
      assert.equal(field("mc.timeout").value, "20");
      await click(button("Reset"));
      assert.deepEqual(sent, [["config set", "mc.timeout", "20"], ["config reset", "mc.timeout"]]);
    });

    it("shows a start setting without a way to change it, and only those of the server", async () => {
      const settings = [setting({ name: "mc.dir", value: "mc", live: false }), setting({ name: "web.token" })];
      await drawIn({ run }, <Settings settings={settings} />);
      assert.match(text(), /mc\.dir.*Only in \.env/);
      assert.doesNotMatch(text(), /web\.token/);
      assert.equal(document.querySelector("form"), null);
    });
  });

  describe("Settings kept for the console", () => {
    it("shows the value without a way to change it, and where to", async () => {
      const java: SettingInfo = {
        name: "mc.java",
        description: "The Java",
        value: "java",
        source: "set",
        live: true,
        consoleOnly: true,
      };
      await drawIn({ run }, <Settings settings={[java]} />);
      assert.match(text(), /mc\.java.*Only in the console/);
      assert.equal(document.querySelector("form"), null);
    });
  });

  describe("Music", () => {
    const song = (title: string) => ({ title, url: `https://youtu.be/${title}`, length: 65 });
    const music: MusicInfo = {
      connected: true,
      paused: false,
      looping: true,
      playing: song("Now"),
      position: 0,
      queue: ["A", "B", "C"].map((title, i) => ({ ...song(title), id: 7 + i })),
    };
    const page = (info?: MusicInfo) => <Music music={info} playlists={[]} guild="g" channels={[]} />;

    it("sends the state it goes to, not the one it is in", async () => {
      await drawIn({ run }, page(music));
      assert.match(text(), /0:00 \/ 1:05/);
      await click(button("⏸ Pause"));
      await click(button("🔁 Loop on"));
      await drawIn({ run }, page({ ...music, paused: true, looping: false }));
      await click(button("▶ Resume"));
      await click(button("🔁 Loop off"));
      assert.deepEqual(sent, [["music pause"], ["music unloop"], ["music unpause"], ["music loop"]]);
    });

    it("keeps the typed song and time when the command failed", async () => {
      result = new Error("The bot is stopping");
      await drawIn({ run }, page(music));
      for (const [label, value, name] of [["Song", "lofi", "Add"], ["Seek to", "1:30", "Seek"]]) {
        await fill(field(label), value);
        await click(button(name));
        assert.equal(field(label).value, value);
      }
      assert.equal(sent.length, 2);
    });

    it("removes the clicked song, whatever its place by then", async () => {
      await drawIn({ run }, page(music));
      await fill(field("Search the queue"), "c");
      const asked = answer(true);
      await click(button("Remove C"));
      assert.deepEqual(asked, ["Remove C from the queue?"]);
      assert.deepEqual(sent, [["music remove", "#9"]]);
    });

    it("shows the picture of each song, from its source or its Youtube link", async () => {
      const [cover, other] = ["https://i1.sndcdn.com/a.jpg", "https://i1.sndcdn.com/b.jpg"];
      const track = { title: "T", url: "https://soundcloud.com/x/t" };
      const queue = [{ ...song("A"), id: 1 }, { ...track, id: 2 }, { ...track, id: 3, picture: other }];
      await drawIn({ run }, page({ ...music, playing: { ...track, picture: cover }, queue }));
      const art = [...document.querySelectorAll(".art")].map((item) => item.getAttribute("src"));
      assert.deepEqual(art, [cover, "https://i.ytimg.com/vi/A/mqdefault.jpg", null, other]);
    });

    it("says when nothing plays", async () => {
      await drawIn({ run }, page({ ...music, playing: undefined, queue: [] }));
      assert.match(text(), /Nothing is playing.*The queue is empty/);
    });
  });

  describe("Players", () => {
    const lastOnline = "2026-01-05T10:00:00.000Z";
    const died = { week: 0, month: 1, all: 7 };
    const alive = { week: 0, month: 0, all: 0 };
    const steve = { player: "Steve", week: 0, month: 3900, all: 360000, lastOnline, online: false, deaths: died };
    const alex = { player: "Alex", week: 600, month: 600, all: 600, lastOnline, online: true, deaths: alive };
    const names = () => [...document.querySelectorAll("tbody strong")].map((item) => item.textContent);

    it("shows the times of the players, sorted by a period", async () => {
      await drawIn({}, <Players players={[steve, alex]} />);
      assert.deepEqual(names(), ["Steve", "Alex"]);
      assert.match(text(), /Steve0m1h 05m100h 00m7/);
      assert.match(text(), /AlexPlaying10m10m10m0Now/);
      await click([...document.querySelectorAll<HTMLElement>("th button")][1]);
      assert.deepEqual(names(), ["Alex", "Steve"]);
    });

    it("says when nobody played, or no server is chosen", async () => {
      await drawIn({}, <Players players={[]} />);
      assert.match(text(), /Nobody has played/);
      await drawIn({}, <Players />);
      assert.match(text(), /Choose a server/);
    });
  });

  describe("ServerLog", () => {
    const line = (id: number) => ({ id, text: `line ${id}` });
    const log = (answers: (LogChunk | Error)[]) => {
      const asked: number[] = [];
      const read = async (after: number) => {
        asked.push(after);
        const next = answers.shift() ?? { lines: [], last: after };
        if (next instanceof Error) throw next;
        return next;
      };
      return { asked, read };
    };

    it("shows the lines, or that there is none", async () => {
      await drawIn({ log: log([{ lines: [], last: 0 }]).read }, <ServerLog />);
      assert.match(text(), /has not printed anything/);
      await clear();
      await drawIn({ log: log([{ lines: [line(1), line(2)], last: 2 }]).read }, <ServerLog />);
      assert.equal(field("Server log").textContent, "line 1\nline 2");
    });

    it("asks for the newer lines, and starts over when the bot restarted", async function () {
      this.timeout(8000);
      const { asked, read } = log([{ lines: [line(8), line(9)], last: 9 }, { lines: [line(1)], last: 1 }]);
      await drawIn({ log: read }, <ServerLog />);
      await settle(2100);
      assert.deepEqual(asked, [0, 9]);
      assert.equal(field("Server log").textContent, "line 1");
    });

    it("says why it cannot load", async () => {
      await drawIn({ log: log([new Error("Bot is gone")]).read }, <ServerLog />);
      assert.deepEqual(alerts(), ["Cannot load the log: Bot is gone"]);
    });
  });
});
