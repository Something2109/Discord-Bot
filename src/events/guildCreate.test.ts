import assert from "node:assert/strict";
import { CommandRegistry } from "../utils/command/Registry";
import { Database } from "../utils/database/Database";

describe("guildCreate", () => {
  it("adds the guild and sends it the slash commands", async () => {
    const { add } = Database;
    const { updateCommands } = CommandRegistry;
    const done: string[] = [];
    Database.add = (id) => (done.push(`add ${id}`), id);
    CommandRegistry.updateCommands = async (id) => void done.push(`commands ${id}`);
    try {
      await require("./guildCreate").execute({ id: "g1" });
      assert.deepEqual(done, ["add g1", "commands g1"]);
    } finally {
      Database.add = add;
      CommandRegistry.updateCommands = updateCommands;
    }
  });
});
