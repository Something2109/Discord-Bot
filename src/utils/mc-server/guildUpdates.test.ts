import assert from "node:assert/strict";
import { guildUpdates } from "./guildUpdates";

describe("guildUpdates", () => {
  it("sends the updates only to a guild that may read them", async () => {
    const sent: string[] = [];
    const updater = {
      guildId: "g1" as string | undefined,
      send: async ({ description }: { description: string }) => void sent.push(description),
    };
    let world = "g1";
    const updates = guildUpdates(updater, (guildId) => guildId === world);

    await updates.send({ description: "own" });
    world = "g2";
    await updates.send({ description: "of another guild" });
    updater.guildId = undefined;
    await updates.send({ description: "no guild" });
    assert.deepEqual(sent, ["own", "no guild"]);
  });
});
