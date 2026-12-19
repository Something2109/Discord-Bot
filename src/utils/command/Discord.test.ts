import assert from "node:assert/strict";
import { render } from "./Discord";

describe("Discord render", () => {
  it("sends a string as a plain message outside a group", () => {
    assert.deepEqual(render("Pong!"), { content: "Pong!" });
  });

  it("sends a string as an embed with the group title", () => {
    const message = render("Paused", "Music Player");
    assert.equal(message.embeds?.length, 1);
    assert.deepEqual(
      { ...(message.embeds![0] as object) },
      {
        color: 0x0099ff,
        title: "Music Player",
        url: undefined,
        description: "Paused",
        fields: undefined,
      }
    );
  });

  it("sends a reply as an embed, without an empty title", () => {
    const embed = render({
      description: "List",
      fields: [{ name: "1. Song", value: "https://youtu.be/x" }],
    }).embeds![0] as { title?: string; fields: unknown[] };
    assert.equal(embed.title, undefined);
    assert.deepEqual(embed.fields, [{ name: "1. Song", value: "https://youtu.be/x" }]);
  });

  it("keeps at most 25 fields and tells how many are left", () => {
    const fields = Array.from({ length: 30 }, (_, i) => ({
      name: `#${i}`,
      value: "v",
    }));
    const embed = render({ description: "Many", fields }, "Title").embeds![0] as {
      fields: { name: string; value: string }[];
    };
    assert.equal(embed.fields.length, 25);
    assert.deepEqual(embed.fields[24], { name: "And", value: "6 more..." });
  });
});
