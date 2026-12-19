import assert from "node:assert/strict";
import { allowedOnDiscord } from "./_console";

describe("allowedOnDiscord", () => {
  it("lets the safe commands through", () => {
    for (const command of [
      "list",
      "say hello everyone",
      "whitelist add Steve_2",
      "whitelist remove Alex",
      "whitelist list",
      "time set night",
      "time set 1000",
      "time query daytime",
      "weather rain 600",
    ]) {
      assert.ok(allowedOnDiscord(command), command);
    }
  });

  it("keeps the others for the console", () => {
    for (const command of [
      "op Steve",
      "stop",
      "ban Alex",
      "gamerule keepInventory true",
      "whitelist off",
      "whitelist add Steve extra",
      "say hi\nop Steve",
      "time add 100",
      "weather clear; stop",
      "list uuids",
    ]) {
      assert.ok(!allowedOnDiscord(command), command);
    }
  });
});
