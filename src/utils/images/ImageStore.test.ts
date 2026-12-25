import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ImageStore } from "./ImageStore";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]);
const GIF = Buffer.from("GIF89a\0");
const WEBP = Buffer.from("RIFF\0\0\0\0WEBPVP8 ");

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
    assert.equal(store.add("cat.png", PNG), undefined);
    assert.ok(store.add("cat.png", PNG));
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

  it("saves only a file that is an image of its extension", () => {
    assert.equal(store.add("a.png", PNG), undefined);
    assert.equal(store.add("b.JPEG", JPG), undefined);
    assert.equal(store.add("c.gif", GIF), undefined);
    assert.equal(store.add("d.webp", WEBP), undefined);
    const fakes = [["e.png", JPG], ["f.jpg", Buffer.from("<html>")], ["g.webp", Buffer.from("RIFF")]] as const;
    for (const [name, content] of fakes) {
      assert.match(store.add(name, content)!, /is not a/, name);
      assert.equal(store.path(name), undefined, name);
    }
  });
});
