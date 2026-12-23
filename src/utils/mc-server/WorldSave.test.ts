import assert from "node:assert/strict";
import { SaveError, WorldSave } from "./WorldSave";

describe("WorldSave", () => {
  let written: string[];
  let save: WorldSave;

  beforeEach(() => {
    written = [];
    save = new WorldSave((text) => written.push(text) > 0, 20);
  });

  it("works on a saved world, with the saving off", async () => {
    const done = save.run(async () => {
      written.push("work");
      return 42;
    });
    assert.deepEqual(written, ["save-off", "save-all flush"]);
    save.off();
    save.saved();
    assert.equal(await done, 42);
    assert.deepEqual(written, ["save-off", "save-all flush", "work", "save-on"]);
  });

  it("turns the saving on again after a failure", async () => {
    const failed = save.run(async () => {
      throw new Error("disk full");
    });
    save.off();
    save.saved();
    await assert.rejects(failed, /disk full/);
    assert.equal(written.pop(), "save-on");

    // Never answers
    await assert.rejects(save.run(async () => assert.fail("not saved")), SaveError);
    assert.equal(written.pop(), "save-on");
  });

  it("drops the work once stopped, turning the saving on only once", async () => {
    let signal: AbortSignal | undefined;
    const dropped = save.run(async (given) => {
      signal = given;
      await new Promise((_, reject) => given.addEventListener("abort", () => reject(given.reason)));
    });
    save.off();
    save.saved();
    await new Promise(setImmediate);
    save.stop();
    assert.equal(signal?.aborted, true);
    await assert.rejects(dropped, SaveError);
    assert.deepEqual(written, ["save-off", "save-all flush", "save-on"]);

    const waiting = save.run(async () => assert.fail("not saved"));
    save.stop();
    await assert.rejects(waiting, SaveError);
  });

  it("refuses a second work, leaving the first alone", async () => {
    const first = save.run(async () => "first");
    await assert.rejects(save.run(async () => "second"), SaveError);
    save.off();
    save.saved();
    assert.equal(await first, "first");
    assert.deepEqual(written, ["save-off", "save-all flush", "save-on"]);
  });

  it("does not take the answer to an older save for its own", async () => {
    let worked = false;
    const done = save.run(async () => void (worked = true));
    save.saved();
    await new Promise(setImmediate);
    assert.equal(worked, false);
    save.off();
    save.saved();
    await done;
    assert.equal(worked, true);
  });
});
