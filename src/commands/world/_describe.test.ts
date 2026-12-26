import assert from "node:assert/strict";
import { worlds } from "./_group";
import describeWorld from "./describe";

describe("world describe", () => {
  const { find, cannotWrite, describe: write } = worlds;
  let written: string[];

  beforeEach(() => {
    written = [];
    worlds.find = (() => ({ id: "g1/survival", name: "Survival" })) as unknown as typeof find;
    worlds.cannotWrite = () => undefined;
    worlds.describe = (_id, description) => {
      if (description.length > 10) return "Too long";
      written.push(description);
      return undefined;
    };
  });
  afterEach(() => Object.assign(worlds, { find, cannotWrite, describe: write }));

  const run = (description: string) =>
    describeWorld.run({ source: "cli", options: { world: "survival", description } } as never);

  it("changes the description, or says why not", async () => {
    assert.equal(await run("With us"), "Changed the description of Survival");
    assert.equal(await run("With all my friends"), "Too long");
    assert.deepEqual(written, ["With us"]);
  });

  it("removes it with none", async () => {
    assert.equal(await run(" none "), "Removed the description of Survival");
    assert.deepEqual(written, [""]);
  });
});
