import assert from "node:assert/strict";
import { matchReplies, suggestReplyNumber, suggestReplyNumbers } from "./search";

describe("Reply search", () => {
  const replies = [
    { sentence: "Watch your language", image: "" },
    { sentence: "", image: "angry_cat.png" },
    { sentence: "Language, please", image: "" },
  ];

  it("finds replies by their text or image, keeping their numbers", () => {
    assert.deepEqual(matchReplies(replies, "LANGUAGE").map(({ number }) => number), [1, 3]);
    assert.deepEqual(matchReplies(replies, "cat").map(({ number }) => number), [2]);
    assert.deepEqual(matchReplies(replies, "").map(({ number }) => number), [1, 2, 3]);
    assert.deepEqual(matchReplies(replies, "2").map(({ number }) => number), [2]);
  });

  it("suggests one number, named by its reply", () => {
    assert.deepEqual(suggestReplyNumber(replies, "please"), [{ name: "3. Language, please", value: "3" }]);
  });

  it("suggests the next number of a list, without the chosen ones", () => {
    assert.deepEqual(suggestReplyNumbers(replies, "1, lang"), [{ name: "1, + 3. Language, please", value: "1,3" }]);
    assert.deepEqual(
      suggestReplyNumbers(replies, "cat").map(({ value }) => value),
      ["2"]
    );
    // Discord refuses a longer value
    const many = Array.from({ length: 50 }, (_, i) => i + 10).join(",");
    assert.deepEqual(suggestReplyNumbers(replies, `${many},cat`), []);
  });
});
