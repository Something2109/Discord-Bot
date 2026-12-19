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
    // Lines of a real 26.4.1 server
    assert.deepEqual(
      parseLine(vanilla("Steve_01[/127.0.0.1:50343] logged in with entity id 15 at (-14.5, 110.0, -54.5)")),
      { type: "join", player: "Steve_01" }
    );
    assert.deepEqual(parseLine(vanilla("Steve_01 lost connection: Disconnected")), {
      type: "leave",
      player: "Steve_01",
    });
    assert.deepEqual(
      parseLine("[12:34:56 INFO]: .BedrockAlex lost connection: Timed out"),
      { type: "leave", player: ".BedrockAlex" }
    );
  });

  it("ignores what players and commands write", () => {
    assert.equal(parseLine(vanilla("<Steve> Alex[/1.2.3.4:5] logged in with entity id 1")), undefined);
    assert.equal(parseLine(vanilla("[Server] Alex lost connection: Disconnected")), undefined);
    // /tellraw and the join message itself on 26.x
    assert.equal(parseLine(vanilla("System chat: Alex[/1.2.3.4:5] logged in with entity id 1")), undefined);
    assert.equal(parseLine(vanilla("System chat: Steve joined the game")), undefined);
    assert.equal(parseLine(vanilla("<Steve> Done (1s)! For help, type \"help\"")), undefined);
  });

  it("ignores the other lines", () => {
    assert.equal(parseLine(vanilla("Preparing spawn area: 83%")), undefined);
    assert.equal(parseLine("Steve joined the game"), undefined);
    assert.equal(parseLine(""), undefined);
  });
});
