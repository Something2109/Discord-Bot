import assert from "node:assert/strict";
import { duration, thumbnail } from "./song";

describe("song", () => {
  it("writes a length as people read it", () => {
    assert.equal(duration(), "");
    assert.equal(duration(5), "0:05");
    assert.equal(duration(245.9), "4:05");
    assert.equal(duration(3723), "1:02:03");
  });

  it("knows the picture of a Youtube song only", () => {
    assert.equal(thumbnail("https://youtu.be/a-b_1"), "https://i.ytimg.com/vi/a-b_1/mqdefault.jpg");
    assert.equal(thumbnail("https://soundcloud.com/a/b"), undefined);
  });
});
