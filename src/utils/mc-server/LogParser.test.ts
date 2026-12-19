import assert from "node:assert/strict";
import { parseLine } from "./LogParser";

describe("parseLine", () => {
  const vanilla = (message: string) =>
    `[12:34:56] [Server thread/INFO]: ${message}`;

  it("finds when the server is ready", () => {
    assert.deepEqual(
      parseLine(vanilla('Done (4.213s)! For help, type "help"')),
      { type: "done" }
    );
    // Paper writes its prefix differently
    assert.deepEqual(
      parseLine('[12:34:56 INFO]: Done (12,5s)! For help, type "help"'),
      { type: "done" }
    );
  });

  it("finds the players joining and leaving", () => {
    assert.deepEqual(parseLine(vanilla("Steve_01 joined the game")), {
      type: "join",
      player: "Steve_01",
    });
    assert.deepEqual(parseLine(vanilla(".BedrockAlex left the game")), {
      type: "leave",
      player: ".BedrockAlex",
    });
  });

  it("ignores what players write", () => {
    assert.equal(parseLine(vanilla("<Steve> Alex joined the game")), undefined);
    assert.equal(parseLine(vanilla("[Server] Alex joined the game")), undefined);
    assert.equal(parseLine(vanilla("* Steve left the game")), undefined);
    assert.equal(parseLine(vanilla("<Steve> Done (1s)! For help, type \"help\"")), undefined);
  });

  it("ignores the other lines", () => {
    assert.equal(parseLine(vanilla("Preparing spawn area: 83%")), undefined);
    assert.equal(parseLine("Steve joined the game"), undefined);
    assert.equal(parseLine(""), undefined);
  });
});
