import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isYoutubeLink, readCookie } from "./YoutubeSource";

describe("YoutubeSource", () => {
  it("knows the links of YouTube, from a phone too, and nothing else", () => {
    for (const link of [
      "https://youtu.be/abc",
      "http://youtu.be/abc",
      "youtu.be/abc",
      "https://www.youtube.com/watch?v=abc",
      "https://m.youtube.com/watch?v=abc",
      "https://music.youtube.com/watch?v=abc",
      "youtube.com/shorts/abc",
      "https://www.youtube.com/playlist?list=abc",
      "https://www.youtube.com/live/abc",
    ]) {
      assert.equal(isYoutubeLink(link), true, link);
    }
    for (const text of ["never gonna give you up", "song youtube.com/watch?v=abc", "https://notyoutube.com/watch"]) {
      assert.equal(isYoutubeLink(text), false, text);
    }
  });

  describe("readCookie", () => {
    let folder: string;
    beforeEach(() => (folder = fs.mkdtempSync(path.join(os.tmpdir(), "cookie-"))));
    afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));
    const file = () => path.join(folder, "youtube.cookie.json");

    it("joins the cookies of the browser export", () => {
      fs.writeFileSync(file(), JSON.stringify([{ name: "a", value: "1" }, { name: "b", value: "2" }]));
      assert.equal(readCookie(file()), "a=1; b=2");
    });

    it("plays without a cookie when the file is missing or broken, instead of failing every song", () => {
      assert.equal(readCookie(file()), undefined);
      for (const content of ["{not json", "{}", "[1, 2]"]) {
        fs.writeFileSync(file(), content);
        assert.equal(readCookie(file()), undefined, content);
      }
    });
  });
});
