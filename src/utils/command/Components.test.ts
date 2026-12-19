import assert from "node:assert/strict";
import { buildRows, componentsText, decodeId, encodeId, withValue } from "./Components";

describe("Components", () => {
  describe("custom ids", () => {
    it("keeps the command and the mode", () => {
      assert.deepEqual(decodeId(encodeId(0, "music skip 2")), {
        command: "music skip 2",
        newMessage: false,
      });
      assert.deepEqual(decodeId(encodeId(3, 'world rename w1 "A B"', true)), {
        command: 'world rename w1 "A B"',
        newMessage: true,
      });
    });

    it("ignores the ids made by something else", () => {
      assert.equal(decodeId("pagination-next"), undefined);
      assert.equal(decodeId("cmd|x|0|music skip"), undefined);
    });

    it("refuses a command longer than Discord allows", () => {
      assert.throws(() => encodeId(0, "x".repeat(100)), /too long for a button/);
    });

    it("quotes a chosen value with spaces", () => {
      assert.equal(withValue("mc-server start", "survival"), "mc-server start survival");
      assert.equal(withValue("world info", "Season 2"), 'world info "Season 2"');
    });
  });

  describe("buildRows", () => {
    const button = (n: number) => ({ label: `B${n}`, command: `cmd ${n}` });
    const ids = (rows: ReturnType<typeof buildRows>) =>
      rows.map((row) => row.toJSON().components.map((c: any) => c.custom_id));

    it("puts 5 buttons per row with unique ids", () => {
      const rows = buildRows({
        description: "",
        buttons: [button(1), button(2), button(3), button(4), button(5), button(6)],
      });
      assert.deepEqual(rows.map((row) => row.components.length), [5, 1]);
      const all = ids(rows).flat();
      assert.equal(new Set(all).size, 6);
    });

    it("gives the same command to two buttons without a duplicate id", () => {
      const rows = buildRows({
        description: "",
        buttons: [{ label: "A", command: "ping" }, { label: "B", command: "ping" }],
      });
      const [first, second] = ids(rows)[0];
      assert.notEqual(first, second);
    });

    it("puts the menu first and keeps at most 5 rows", () => {
      const rows = buildRows({
        description: "",
        select: {
          placeholder: "Choose",
          command: "mc-server start",
          choices: Array.from({ length: 30 }, (_, i) => ({ name: `W${i}`, value: `w${i}` })),
        },
        buttons: Array.from({ length: 30 }, (_, i) => button(i)),
      });
      assert.equal(rows.length, 5);
      const menu = rows[0].toJSON().components[0] as any;
      assert.equal(menu.type, 3);
      assert.equal(menu.options.length, 25);
      assert.equal(rows.slice(1).reduce((sum, row) => sum + row.components.length, 0), 20);
    });

    it("skips an empty menu and sets the button style", () => {
      const rows = buildRows({
        description: "",
        select: { placeholder: "Choose", command: "x", choices: [] },
        buttons: [{ label: "Stop", command: "music stop", style: "danger", disabled: true }],
      });
      const json = rows[0].toJSON().components[0] as any;
      assert.equal(rows.length, 1);
      assert.equal(json.style, 4);
      assert.equal(json.disabled, true);
    });

    it("makes no row without components", () => {
      assert.deepEqual(buildRows({ description: "Plain" }), []);
    });
  });

  describe("componentsText", () => {
    it("shows the commands to type in the console", () => {
      assert.deepEqual(
        componentsText({
          description: "",
          buttons: [
            { label: "Skip", command: "music skip" },
            { label: "Off", command: "music stop", disabled: true },
          ],
          select: {
            placeholder: "Choose a world",
            command: "mc-server start",
            choices: [
              { name: "Survival", value: "survival" },
              { name: "creative", value: "creative" },
            ],
          },
        }),
        [
          "\t[Skip: music skip]",
          "\tChoose a world: mc-server start <choice>",
          "\t\tsurvival: Survival",
          "\t\tcreative",
        ]
      );
    });
  });
});
