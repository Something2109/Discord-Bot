import assert from "node:assert/strict";
import { MusicManager } from "../../utils/music/MusicManager";
import add from "./add";

const FILE = "https://cdn.discordapp.com/attachments/1/2/song.mp3?ex=1&is=2&hm=3";

describe("music add", () => {
  const guildId = "g-add";
  const context = (options: { url?: string; file?: string }) => ({ guildId, options, source: "discord" }) as any;
  let asked: string[];
  let by: string | undefined;

  beforeEach(() => {
    asked = [];
    const { player } = MusicManager.get(guildId);
    player.add = async (link: string, user?: string) => {
      by = user;
      asked.push(link);
      return [{ url: link, title: "Song" }];
    };
  });
  afterEach(() => MusicManager.destroy(guildId));

  it("adds the link or the words, and the file attached on Discord", async () => {
    await add.run(context({ url: "some words" }));
    await add.run(context({ file: FILE }));
    assert.deepEqual(asked, ["some words", FILE]);
  });

  it("tells the player who asked, on Discord", async () => {
    await add.run({ ...context({ url: "words" }), interaction: { user: { id: "42" } } });
    assert.equal(by, "42");
    await add.run(context({ url: "words" }));
    assert.equal(by, undefined);
  });

  it("asks for a link or a file before joining the voice channel", async () => {
    // Reading the user of the interaction is the first step of joining
    const interaction = new Proxy({}, { get: () => assert.fail("joined the channel") });
    const before = (options: { url?: string; file?: string }) => add.before!({ ...context(options), interaction });

    assert.match(String(await before({})), /link/);
    assert.match(String(await before({ url: "words", file: FILE })), /not both/);
  });

  it("refuses a file that is not audio, instead of searching its link on YouTube", async () => {
    const file = "https://cdn.discordapp.com/attachments/1/2/archive.zip?ex=1";
    const interaction = new Proxy({}, { get: () => assert.fail("joined the channel") });
    assert.match(String(await add.before!({ ...context({ file }), interaction })), /cannot be played/);
    assert.deepEqual(asked, []);
  });
});
