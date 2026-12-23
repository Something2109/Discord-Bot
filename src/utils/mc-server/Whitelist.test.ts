import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AnswerError } from "./ServerAnswers";
import { Whitelist } from "./Whitelist";

describe("Whitelist", () => {
  let directory: string;
  let enabled: string | undefined;
  let sent: string[];
  let says: string;
  let whitelist: Whitelist;

  const write = (text: string) => fs.writeFileSync(path.join(directory, "whitelist.json"), text);
  const players = (...names: string[]) => write(JSON.stringify(names.map((name) => ({ uuid: "u", name }))));

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "whitelist-"));
    enabled = "true";
    sent = [];
    whitelist = new Whitelist({
      directory,
      property: () => enabled,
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
    assert.deepEqual(whitelist.info(), { enabled: true, players: [] });
    enabled = undefined;
    players("steve", "Alex");
    assert.deepEqual(whitelist.info(), { enabled: false, players: ["Alex", "steve"] });
    write("");
    assert.match(whitelist.info().error!, /cannot read/i);
    write('{"name": "Steve"}');
    assert.match(whitelist.info().error!, /cannot read/i);
    write('[{"name": "Steve"}, {"uuid": "u"}, null]');
    assert.deepEqual(whitelist.info().players, ["Steve"]);
  });

  it("tells the result of adding a player", async () => {
    says = "Added Steve to the whitelist";
    assert.equal(await whitelist.add("steve"), "Added Steve to the whitelist");
    assert.deepEqual(sent, ["whitelist add steve"]);
    says = "Player is already whitelisted";
    assert.equal(await whitelist.add("steve"), "steve is already in the whitelist");
    says = "That player does not exist";
    assert.match(await whitelist.add("steve"), /no player named steve/i);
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
