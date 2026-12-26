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

  it("finds when the world is saved, only told by the server", () => {
    assert.deepEqual(parseLine(vanilla("Saved the game")), { type: "saved" });
    assert.deepEqual(parseLine("[12:34:56 INFO]: Saved the world"), { type: "saved" });
    assert.equal(parseLine(vanilla("<Steve> Saved the game"))?.type, "chat");
    assert.equal(parseLine(vanilla("[Steve: Saved the game]")), undefined);
    for (const off of ["Automatic saving is now disabled", "Saving is already turned off"]) {
      assert.deepEqual(parseLine(vanilla(off)), { type: "save-off" });
      assert.equal(parseLine(vanilla(`<Steve> ${off}`))?.type, "chat");
    }
    for (const stop of ["Stopping the server", "Stopping server"]) {
      assert.deepEqual(parseLine(vanilla(stop)), { type: "stopping" });
    }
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

  it("finds a player joining over IPv6, whose address has brackets too", () => {
    assert.deepEqual(
      parseLine(
        "[12:00:00] [Server thread/INFO]: Steve[/[fd7a:115c:a1e0:0:0:0:0:1]:50343] logged in with entity id 1"
      ),
      { type: "join", player: "Steve" }
    );
  });

  it("reads the chat of the players", () => {
    const chat = { type: "chat", player: "Steve", text: "hi <Alex> [x]: y" };
    assert.deepEqual(parseLine(vanilla("<Steve> hi <Alex> [x]: y")), chat);
    assert.deepEqual(parseLine(vanilla("[Not Secure] <Steve> hi <Alex> [x]: y")), chat);
    assert.deepEqual(parseLine("[12:34:56] [Async Chat Thread - #0/INFO]: <Steve> hi <Alex> [x]: y"), chat);
    assert.deepEqual(parseLine("[12:34:56 INFO]: <Steve> hi <Alex> [x]: y"), chat);
  });

  it("reads the deaths", () => {
    for (const how of [
      "was slain by Zombie",
      "was shot by Skeleton using [Bow]",
      "was blown up by Creeper",
      "fell from a high place",
      "hit the ground too hard",
      "drowned",
      "blew up",
      "burned to death",
      "tried to swim in lava",
      "starved to death",
      "didn't want to live in the same world as Alex",
    ]) {
      assert.deepEqual(parseLine(vanilla(`Steve ${how}`)), { type: "death", player: "Steve", text: `Steve ${how}` });
    }
  });

  it("does not take the other lines of a player for a death", () => {
    for (const line of [
      "Steve moved too quickly! 1.0,2.0,3.0",
      "Steve was kicked for floating too long!",
      "System chat: [Discord] Alex: Steve drowned",
      "System chat: * Steve drowned",
      "[Not Secure] * Alex drowned",
      "[Steve] <Alex> hi",
      "[Not Secure] [Steve] Alex drowned",
    ]) {
      assert.equal(parseLine(vanilla(line)), undefined, line);
    }
    assert.equal(parseLine(vanilla("<Steve> Alex drowned"))?.type, "chat");
  });

  it("reads the deaths and advancements 26.x writes as system chat", () => {
    const text = "Steve was slain by Zombie";
    assert.deepEqual(parseLine(vanilla(`System chat: ${text}`)), { type: "death", player: "Steve", text });
    const made = "Steve has made the advancement [Stone Age]";
    assert.deepEqual(parseLine(vanilla(`System chat: ${made}`)), { type: "advancement", player: "Steve", text: made });
    assert.equal(parseLine(vanilla(`<Alex> System chat: ${text}`))?.type, "chat");
  });

  it("reads the advancements of each kind", () => {
    for (const how of [
      "has made the advancement [Stone Age]",
      "has completed the challenge [How Did We Get Here?]",
      "has reached the goal [Sky's the Limit]",
    ]) {
      const text = `Steve ${how}`;
      assert.deepEqual(parseLine(vanilla(text)), { type: "advancement", player: "Steve", text });
    }
    assert.equal(parseLine(vanilla("<Alex> Steve has made the advancement [Stone Age]"))?.type, "chat");
    assert.equal(parseLine(vanilla("Steve has made the advancement")), undefined);
  });

  it("does not take what players and commands write for an event of the server", () => {
    assert.equal(parseLine(vanilla("<Steve> Alex[/1.2.3.4:5] logged in with entity id 1"))?.type, "chat");
    assert.equal(parseLine(vanilla("[Server] Alex lost connection: Disconnected")), undefined);
    // /tellraw and the join message itself on 26.x
    assert.equal(parseLine(vanilla("System chat: Alex[/1.2.3.4:5] logged in with entity id 1")), undefined);
    assert.equal(parseLine(vanilla("System chat: Steve joined the game")), undefined);
    assert.equal(parseLine(vanilla("<Steve> Done (1s)! For help, type \"help\""))?.type, "chat");
  });

  it("ignores the other lines", () => {
    assert.equal(parseLine(vanilla("Preparing spawn area: 83%")), undefined);
    assert.equal(parseLine("Steve joined the game"), undefined);
    assert.equal(parseLine(""), undefined);
  });
});
