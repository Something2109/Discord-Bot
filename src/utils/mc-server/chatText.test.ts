import assert from "node:assert/strict";
import { chatText } from "./chatText";

describe("chatText", () => {
  const message = (cleanContent: string, types: (string | null)[] = [], stickers = 0) =>
    ({
      cleanContent,
      attachments: new Map(types.map((contentType, i) => [String(i), { contentType }])),
      stickers: { size: stickers },
    }) as never;

  it("gives the text with names instead of mentions", () => {
    assert.equal(chatText(message("hi @Alex")), "hi @Alex");
  });

  it("names what the game cannot show", () => {
    assert.equal(chatText(message("look", ["image/png", "text/plain", null])), "look [image] [file] [file]");
    assert.equal(chatText(message("", ["image/png"])), "[image]");
    assert.equal(chatText(message("", [], 1)), "[sticker]");
  });
});
