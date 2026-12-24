import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AnswerError } from "./ServerAnswers";
import { Whitelist } from "./Whitelist";

const G1 = "111111111111111111";
const G2 = "222222222222222222";

describe("Whitelist", () => {
  let directory: string;
  let enabled: string | undefined;
  let sent: string[];
  let says: string;
  let read: string[];
  let whitelist: Whitelist;

  const folder = (guildId: string) => path.join(directory, guildId);
  const write = (text: string, guildId = G1) => fs.writeFileSync(path.join(folder(guildId), "whitelist.json"), text);
  const players = (...names: string[]) => write(JSON.stringify(names.map((name) => ({ uuid: "u", name }))));

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "whitelist-"));
    fs.mkdirSync(folder(G1));
    fs.mkdirSync(folder(G2));
    enabled = "true";
    sent = [];
    read = [];
    whitelist = new Whitelist({
      world: `${G1}/a`,
      directoryOf: folder,
      property: (key, guildId) => {
        read.push(`${key} ${guildId}`);
        return guildId === G1 ? enabled : "false";
      },
      ask: async (command, answer) => {
        sent.push(command);
        const match = says.match(answer);
        if (!match) throw new AnswerError("The server did not answer");
        return match;
      },
    });
  });
  afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

  it("reads the files of the server", () => {
    assert.deepEqual(whitelist.info(G1), { enabled: true, players: [] });
    // The server is writing its properties
    enabled = undefined;
    assert.equal(whitelist.info(G1).enabled, true);
    enabled = "false";
    players("steve", "Alex");
    assert.deepEqual(whitelist.info(G1), { enabled: false, players: ["Alex", "steve"] });
    write("");
    assert.match(whitelist.info(G1).error!, /cannot read/i);
    write('{"name": "Steve"}');
    assert.match(whitelist.info(G1).error!, /cannot read/i);
    write('[{"name": "Steve"}, {"uuid": "u"}, null]');
    assert.deepEqual(whitelist.info(G1).players, ["Steve"]);
  });

  it("keeps one list for each guild", () => {
    players("Steve");
    write(JSON.stringify([{ uuid: "u", name: "Alex" }]), G2);
    assert.deepEqual(whitelist.info(G1), { enabled: true, players: ["Steve"] });
    assert.deepEqual(whitelist.info(G2), { enabled: false, players: ["Alex"] });
    assert.deepEqual(read, [`white-list ${G1}`, `white-list ${G2}`]);
  });

  it("keeps the last value of each guild while its properties are written", () => {
    whitelist.info(G1);
    enabled = undefined;
    assert.equal(whitelist.info(G2).enabled, false);
    assert.equal(whitelist.info(G1).enabled, true);
  });

  it("refuses what is not a guild, reading no file", () => {
    for (const guildId of ["", "..", "a", `${G1}/x`, `../${G1}`]) {
      assert.match(whitelist.info(guildId).error!, /not a server/i, guildId);
    }
    assert.deepEqual(read, []);
  });

  it("reads back the list of the guild of the world", async () => {
    write(JSON.stringify([{ uuid: "u", name: "Alex" }]), G2);
    says = "Whitelist is now turned on";
    assert.match(await whitelist.turn(true), /empty/);
    assert.deepEqual(read, [`white-list ${G1}`]);
  });

  it("tells the result of adding a player", async () => {
    says = "Added Steve to the whitelist";
    assert.equal(await whitelist.add("steve"), "Added Steve to the whitelist");
    assert.deepEqual(sent, ["whitelist add steve"]);
    says = "Player is already whitelisted";
    assert.equal(await whitelist.add("steve"), "steve is already in the whitelist");
    says = "That player does not exist";
    assert.match(await whitelist.add("steve"), /no player named steve.*Mojang/i);
    says = "Added Alex to the whitelist";
    assert.match(await whitelist.add("steve"), /did not answer/);
    says = "Added aXb to the whitelist";
    assert.match(await whitelist.add("a.b"), /did not answer/);
  });

  it("tells the result of removing a player", async () => {
    says = "Removed Steve from the whitelist";
    assert.equal(await whitelist.remove("Steve"), "Removed Steve from the whitelist");
    says = "Player is not whitelisted";
    assert.equal(await whitelist.remove("Steve"), "Steve is not in the whitelist");
  });

  it("explains why a listed player is not found", async () => {
    players("OldName");
    for (const answer of ["That player does not exist", "Player is not whitelisted"]) {
      says = answer;
      assert.match(await whitelist.remove("oldname"), /new name/);
    }
  });

  it("writes the names as asked", async () => {
    says = "Added _Alex_ to the whitelist";
    assert.equal(await whitelist.add("_alex_", (name) => `<${name}>`), "Added <_Alex_> to the whitelist");
  });

  it("runs the console commands changing it, leaving the others", async () => {
    says = "Added Steve to the whitelist";
    assert.equal(await whitelist.run("whitelist add Steve"), "Added Steve to the whitelist");
    says = "Whitelist is now turned off";
    assert.equal(await whitelist.run("whitelist off"), "The whitelist is now off");
    for (const other of ["whitelist list", "whitelist add a b", "say whitelist off", "list"]) {
      assert.equal(whitelist.run(other), undefined);
      assert.equal(Whitelist.changes(other), false, other);
    }
    assert.equal(Whitelist.changes("whitelist remove Steve"), true);
  });

  it("tells when the files cannot be read", () => {
    const broken = new Whitelist({
      world: `${G1}/a`,
      directoryOf: folder,
      property: () => {
        throw new Error("locked");
      },
      ask: async () => assert.fail(),
    });
    assert.match(broken.info(G1).error!, /cannot read.*locked/i);
  });

  it("reminds that the whitelist is off", async () => {
    enabled = "false";
    says = "Added Steve to the whitelist";
    assert.match(await whitelist.add("Steve"), /^Added Steve to the whitelist\. .*is off/);
  });

  it("refuses what is not one name, sending nothing", async () => {
    for (const name of ["", "a b", "Steve\nop Steve", "@a", "x".repeat(17), "Steve;", "Stéve"]) {
      assert.match(await whitelist.add(name), /not a player name/);
      assert.match(await whitelist.remove(name), /not a player name/);
    }
    assert.deepEqual(sent, []);
  });

  it("turns on and off, warning about an empty list", async () => {
    says = "Whitelist is now turned on";
    assert.match(await whitelist.turn(true), /^The whitelist is now on.*empty/);
    players("Steve");
    assert.equal(await whitelist.turn(true), "The whitelist is now on");
    says = "Whitelist is already turned off";
    assert.equal(await whitelist.turn(false), "The whitelist is already off");
    assert.deepEqual(sent, ["whitelist on", "whitelist on", "whitelist off"]);
  });
});
