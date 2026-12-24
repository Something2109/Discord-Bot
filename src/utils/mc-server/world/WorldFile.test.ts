import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readWorldFile, WORLD_FILE, writeWorldFile } from "./WorldFile";

describe("World file", () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "world-file-"));
  });

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("reads nothing from a folder without the file", () => {
    assert.deepEqual(readWorldFile(dir), { meta: {} });
  });

  it("keeps the other fields when writing one", () => {
    writeWorldFile(dir, { name: "Survival", version: "1.21.4" });
    writeWorldFile(dir, { description: "Main" });
    assert.deepEqual(readWorldFile(dir).meta, { name: "Survival", version: "1.21.4", description: "Main" });
    assert.equal(fs.readFileSync(path.join(dir, WORLD_FILE), "utf8").endsWith("}\n"), true);
  });

  it("drops fields of the wrong type or a version that is not a version", () => {
    fs.writeFileSync(path.join(dir, WORLD_FILE), JSON.stringify({ version: "../../x", name: 3, description: "ok" }));
    const { meta, error } = readWorldFile(dir);
    assert.deepEqual(meta, { description: "ok" });
    assert.match(String(error), /version/);
  });

  it("drops a name or description that is too long", () => {
    const long = { name: "n".repeat(101), description: "d".repeat(1001) };
    fs.writeFileSync(path.join(dir, WORLD_FILE), JSON.stringify(long));
    const { meta, error } = readWorldFile(dir);
    assert.deepEqual(meta, {});
    assert.match(String(error), /name/);
    assert.match(String(error), /description/);
  });

  it("tells a broken file instead of throwing", () => {
    fs.writeFileSync(path.join(dir, WORLD_FILE), "{");
    const { meta, error } = readWorldFile(dir);
    assert.deepEqual(meta, {});
    assert.match(String(error), /bot-world\.json/);
  });
});
