import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Command } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";

describe("mc-whitelist access", () => {
  let folder: string;
  const load = (name: string) => require(`./${name}`).default as Command;

  // Loading a command opens the database, which must not be the real one
  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "whitelist-"));
    Database.use(folder);
  });
  after(() => {
    // Windows cannot delete the file while it is open
    Database["sqlite"]?.db.close();
    Database.use(path.join(".", "database"));
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it("lets everyone read and only managers change", () => {
    assert.equal(load("list").permission, undefined);
    for (const name of ["add", "remove", "on", "off"]) assert.equal(load(name).permission, "ManageGuild", name);
  });

  it("checks the guild before a change from Discord", () => {
    const { checkGuild } = require("../../utils/mc-server/checkGuild");
    for (const name of ["add", "remove", "on"]) assert.equal(load(name).before, checkGuild, name);
  });

  it("never turns it off from Discord", () => {
    assert.deepEqual(load("off").surfaces, ["cli", "web"]);
  });
});
