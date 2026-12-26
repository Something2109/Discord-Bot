import assert from "node:assert/strict";
import type { AnyCommand } from "../../utils/command/Command";
import { MusicManager } from "../../utils/music/MusicManager";
import type { ReplyMessage } from "../../utils/web/types";

describe("music remove", () => {
  const GUILD = "g-remove";
  const remove: AnyCommand = require("./remove").default;
  const run = async (position: string, number?: number) =>
    ((await remove.run({ source: "cli", guildId: GUILD, options: { position, number } } as never)) as ReplyMessage)
      .description;

  beforeEach(() => {
    const { player } = MusicManager.get(GUILD);
    (player as any).library = { stream: () => new Promise(() => {}) };
    player.enqueue(["Now", "A", "B", "C", "D"].map((title) => ({ url: title, title })));
  });
  afterEach(() => MusicManager.destroy(GUILD));

  const titles = () => MusicManager.get(GUILD).player.list.map((song) => song.title);

  it("removes the song of the menu after the queue moved", async () => {
    const { player } = MusicManager.get(GUILD);
    const { id } = player.list[2];
    player.skip(null);
    assert.match(await run(`#${id}`), /^Removed C\./);
    assert.deepEqual(titles(), ["B", "D"]);
    assert.match(await run(`#${id}`), /no longer in the queue/);
    assert.deepEqual(titles(), ["B", "D"]);
  });

  it("removes by position, with the songs after it", async () => {
    assert.match(await run("2", 2), /^Removed B, C\./);
    assert.deepEqual(titles(), ["A", "D"]);
  });

  it("refuses a position that is not one", async () => {
    for (const position of ["0", "-1", "9", "1.5", "A"]) assert.match(await run(position), /no song at/, position);
    assert.equal(titles().length, 4);
  });
});
