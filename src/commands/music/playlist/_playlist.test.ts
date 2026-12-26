import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readOptions, tokenize } from "../../../utils/command/Cli";
import type { AnyCommand, Reply, Result } from "../../../utils/command/Command";
import { buildRows, withValue } from "../../../utils/command/Components";
import { Database } from "../../../utils/database/Database";
import { MusicManager } from "../../../utils/music/MusicManager";
import type { AudioInfo } from "../../../utils/music/sources/MusicSource";
import { suggestPlaylists } from "./_group";
import list from "./list";
import play from "./play";
import remove from "./remove";
import save from "./save";
import show from "./show";

describe("music playlist", () => {
  let folder: string;
  let asked: string[];
  let joined: number;

  const song = (title: string): AudioInfo => ({ title, url: `https://youtu.be/${title}`, length: 60 });
  const titles = (songs?: AudioInfo[]) => songs?.map(({ title }) => title);
  const player = () => MusicManager.get("g1").player;
  const playlists = () => Database.get("g1")!.playlists;
  const text = (result: Result | void) => (typeof result === "object" ? result.description : result);

  /** On Discord, as a member with or without Manage Server; on the console without it. */
  const run = async (command: AnyCommand, line: string, manager?: boolean): Promise<Result> => {
    const options = readOptions(command.options, tokenize(line));
    if (typeof options === "string") return options;
    const interaction = manager !== undefined && {
      user: { id: "42" },
      memberPermissions: { has: () => manager },
      member: { voice: { channel: { id: "voice" } }, permissions: { has: () => false } },
      channel: {},
    };
    const context = { source: "cli", guildId: "g1", options, interaction: interaction || undefined } as never;
    return (await command.before?.(context)) ?? command.run(context);
  };

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "playlists-"));
    Database.use(folder);
    Database.add("g1");
    asked = [];
    joined = 0;
    const music = MusicManager.get("g1");
    music.connection.connect = async () => void ++joined;
    (music.player as any).library = {
      find: async (link: string) => {
        asked.push(link);
        return [song("X"), song("Y")];
      },
      stream: () => new Promise(() => {}),
    };
  });
  afterEach(() => {
    MusicManager.destroy("g1");
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("saves the song playing, then the queue", async () => {
    player().enqueue([song("A"), song("B"), song("C")]);
    assert.equal(text(await run(save, "mix", false)), "Saved 3 songs in mix");
    assert.deepEqual(titles(playlists().songs("mix")), ["A", "B", "C"]);
    assert.deepEqual(asked, []);
  });

  it("refuses to save nothing", async () => {
    assert.match(text(await run(save, "mix"))!, /no song/i);
  });

  it("saves the songs of a link, leaving the queue alone", async () => {
    player().enqueue([song("A"), song("B")]);
    assert.equal(text(await run(save, "mix https://youtu.be/x")), "Saved 2 songs in mix");
    assert.deepEqual(asked, ["https://youtu.be/x"]);
    assert.deepEqual(titles(playlists().songs("mix")), ["X", "Y"]);
    assert.deepEqual(titles(player().list), ["B"]);
  });

  it("tells why the songs of a link cannot be read", async () => {
    (player() as any).library.find = async () => {
      throw new Error("private video");
    };
    assert.equal(text(await run(save, "mix https://youtu.be/x")), "Cannot read the songs: private video");
  });

  it("replaces a playlist only with Manage Server on Discord", async () => {
    playlists().save("mix", [song("Old")]);
    assert.match(text(await run(save, "mix https://youtu.be/x true", false))!, /Manage Server/);
    assert.match(text(await run(save, "mix https://youtu.be/x", true))!, /already/);
    assert.deepEqual(asked, [], "refused before asking YouTube");
    assert.deepEqual(titles(playlists().songs("mix")), ["Old"]);

    assert.equal(text(await run(save, "Mix https://youtu.be/x true", false)), "Saved 2 songs in Mix");
    assert.equal(text(await run(save, "mix https://youtu.be/x true", true)), "Saved 2 songs in mix");
    assert.equal(text(await run(save, "mix https://youtu.be/x true")), "Saved 2 songs in mix");
  });

  it("does not join the voice channel for an unknown playlist", async () => {
    assert.equal(await run(play, "nothing", false), "No playlist named nothing");
    assert.equal(joined, 0);
  });

  it("adds a playlist at the end of the queue", async () => {
    player().enqueue([song("A"), song("B")]);
    playlists().save("nhạc trẻ", [song("C"), song("D")]);
    assert.equal(text(await run(play, "nhạc trẻ", false)), "Added 2 songs of nhạc trẻ");
    assert.equal(joined, 1);
    assert.deepEqual(titles(player().list), ["B", "C", "D"]);
    assert.deepEqual(player().list.map(({ by }) => by), [undefined, "42", "42"]);
  });

  it("removes a playlist, with Manage Server", async () => {
    playlists().save("mix", [song("A")]);
    assert.equal(remove.permission, "ManageGuild");
    assert.equal(await run(remove, "mix"), "Removed the playlist mix");
    assert.equal(await run(remove, "mix"), "No playlist named mix");
  });

  it("lists the playlists with a menu to play one", async () => {
    assert.equal(text(await run(list, "")), "No playlist saved");
    playlists().save("mix", [song("A"), song("B")]);
    const reply = (await run(list, "")) as Reply;
    assert.equal(reply.description, "**mix**: 2 songs, 2:00");
    assert.equal(reply.select?.command, "music playlist play");
    assert.deepEqual(reply.select?.choices, [{ name: "mix", value: "mix" }]);
  });

  it("shows a playlist by pages, with ids Discord accepts for the longest name", async () => {
    const name = `a ${"b".repeat(48)}`;
    playlists().save(name, Array.from({ length: 23 }, (_, i) => song(`S${i + 1}`)));
    const reply = (await run(show, `"${name}" 2`)) as Reply;
    assert.equal(reply.description, `${name}, page 2 of 3:`);
    assert.equal(reply.fields?.[0].name, "11. S11");
    assert.deepEqual(reply.buttons?.map(({ command }) => command), [
      `music playlist show "${name}" 1`,
      `music playlist show "${name}" 3`,
      `music playlist play "${name}"`,
    ]);
    assert.doesNotThrow(() => buildRows(reply));
    assert.equal(await run(show, "nothing"), "No playlist named nothing");
  });

  it("shows a long name typed in another Unicode form", async () => {
    const name = "ế".repeat(50).normalize("NFC");
    playlists().save(name, [song("A")]);
    const reply = (await run(show, `"${name.normalize("NFD")}"`)) as Reply;
    assert.equal(reply.description, `${name}, page 1 of 1:`);
    assert.doesNotThrow(() => buildRows(reply));
  });

  it("plays a name between single quotes from the menu", async () => {
    playlists().save("'chill'", [song("A")]);
    const { select } = (await run(list, "")) as Reply;
    const line = withValue(select!.command, select!.choices[0].value);
    assert.deepEqual(tokenize(line).slice(3), ["'chill'"]);
  });

  it("suggests the names whatever their case", () => {
    playlists().save("Nhạc Trẻ", [song("A")]);
    playlists().save("nhạc trẻ", [song("A")]);
    playlists().save("rock", [song("A")]);
    const found = suggestPlaylists({ source: "discord", guildId: "g1", typed: "NHẠC", given: {} });
    assert.deepEqual(found.map(({ value }) => value).sort(), ["Nhạc Trẻ", "nhạc trẻ"].sort());
  });
});
