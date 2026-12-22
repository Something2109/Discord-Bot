import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ImageStore } from "./ImageStore";

describe("ImageStore", () => {
  let folder: string;
  let store: ImageStore;

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "images-"));
    store = new ImageStore(path.join(folder, "images"));
  });
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  it("saves, lists and removes images", () => {
    assert.deepEqual(store.list(), []);
    assert.equal(store.add("cat.png", Buffer.from("x")), undefined);
    assert.ok(store.add("cat.png", Buffer.from("x")));
    assert.deepEqual(store.list(), ["cat.png"]);
    assert.equal(store.remove("cat.png"), true);
    assert.equal(store.remove("cat.png"), false);
  });

  it("refuses names leaving the folder, other files and empty images", () => {
    for (const name of ["../a.png", "a/b.png", "..\\a.png", ".env", "a.txt", "a,b.png"]) {
      assert.ok(store.add(name, Buffer.from("x")), name);
      assert.equal(store.path(name), undefined);
    }
    assert.ok(store.add("a.png", Buffer.alloc(0)));
  });
});
