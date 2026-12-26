import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
import Console from "./Console";

describe("Console", () => {
  const internals = Console as any;

  afterEach(() => internals.terminal?.close());

  it("keeps reading what is typed while lines are printed", async () => {
    const input = new PassThrough();
    const output = Object.assign(new PassThrough(), { isTTY: true, columns: 80 });
    output.resume();
    internals.terminal = internals.createInterface(input, output);
    const lines: string[] = [];
    internals.terminal.on("line", (line: string) => lines.push(line));

    input.write("mc-server st");
    await sleep(5);
    Console.print("a line of the server");
    input.write("op\n");
    await sleep(20);
    assert.deepEqual(lines, ["mc-server stop"]);
  });
});
