import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { MusicLibrary } from "./MusicLibrary";
import { AudioInfo, MusicSource } from "./MusicSource";

/** A source of the links starting with its prefix, telling what it was asked. */
const fake = (name: string, prefix: string, searches = false) => {
  const asked: string[] = [];
  const source: MusicSource = {
    name,
    handles: (link) => link.startsWith(prefix),
    find: async (link) => (asked.push(`find ${link}`), [{ url: link, title: name }]),
    stream: async (song, start) => {
      asked.push(`stream ${song.url} ${start}`);
      return { stream: Readable.from([]), opus: true };
    },
    ...(searches && {
      search: async (words: string) => (asked.push(`search ${words}`), [{ url: `${prefix}x`, title: words }]),
    }),
  };
  return { source, asked };
};

describe("MusicLibrary", () => {
  const tube = fake("Tube", "tube:", true);
  const cloud = fake("Cloud", "cloud:");
  const library = new MusicLibrary([tube.source, cloud.source]);
  beforeEach(() => {
    tube.asked.length = 0;
    cloud.asked.length = 0;
  });

  it("gives a link to its source, and words to the source that searches", async () => {
    await library.find("cloud:track");
    await library.find("some words");
    assert.deepEqual(cloud.asked, ["find cloud:track"]);
    assert.deepEqual(tube.asked, ["search some words"]);
  });

  it("plays a song from the source of its link, from a second when seeking", async () => {
    const song: AudioInfo = { url: "cloud:track", title: "T" };
    await library.stream(song, 30);
    assert.deepEqual(cloud.asked, ["stream cloud:track 30"]);
  });

  it("refuses a song no source plays, and words when no source searches", async () => {
    await assert.rejects(library.stream({ url: "gone:track", title: "G" }), /No source plays gone:track/);
    await assert.rejects(new MusicLibrary([cloud.source]).find("words"), /No source can search/);
  });
});
