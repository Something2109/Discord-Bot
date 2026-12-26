import assert from "node:assert/strict";
import { PlaylistList } from "./Playlists";
import { SqliteStore } from "./Store";

describe("PlaylistList", () => {
  let store: SqliteStore;
  let playlists: PlaylistList;

  const songs = (count: number, name = "Song") =>
    Array.from({ length: count }, (_, i) => ({ url: `https://youtu.be/${i}`, title: `${name} ${i}`, length: 60 }));

  beforeEach(() => {
    store = new SqliteStore(":memory:");
    store.addGuild("g1");
    store.addGuild("g2");
    playlists = new PlaylistList(store, "g1");
  });
  afterEach(() => store.db.close());

  it("gives the songs back in order", () => {
    const text = "61" as unknown as number;
    assert.equal(
      playlists.save(" mix ", [
        { url: "https://youtu.be/b", title: "B", length: text },
        { url: "https://soundcloud.com/x/a", title: "A", picture: "https://i1.sndcdn.com/a.jpg" },
      ]),
      undefined
    );
    assert.deepEqual(playlists.songs("mix"), [
      { url: "https://youtu.be/b", title: "B", length: 61, picture: undefined },
      { url: "https://soundcloud.com/x/a", title: "A", length: undefined, picture: "https://i1.sndcdn.com/a.jpg" },
    ]);
    assert.deepEqual(playlists.list(), [{ name: "mix", count: 2, length: 61 }]);
  });

  it("keeps names differing in case apart", () => {
    assert.equal(playlists.save("Nhạc Trẻ", songs(1, "Upper")), undefined);
    assert.equal(playlists.save("nhạc trẻ", songs(2, "Lower")), undefined);
    assert.equal(playlists.find("Nhạc Trẻ"), "Nhạc Trẻ");
    assert.equal(playlists.find("NHẠC TRẺ"), undefined);

    assert.equal(playlists.save("nhạc trẻ", songs(3, "New"), true), undefined);
    assert.equal(playlists.songs("Nhạc Trẻ")?.[0].title, "Upper 0");
    assert.equal(playlists.remove("nhạc trẻ"), true);
    assert.deepEqual(playlists.list().map(({ name }) => name), ["Nhạc Trẻ"]);
  });

  it("finds a name typed in another Unicode form", () => {
    playlists.save("nhạc trẻ".normalize("NFD"), songs(1));
    assert.equal(playlists.find("nhạc trẻ".normalize("NFC")), "nhạc trẻ".normalize("NFC"));
    assert.equal(playlists.songs("nhạc trẻ".normalize("NFD"))?.length, 1);
  });

  it("refuses a used name, unless it is replaced", () => {
    playlists.save("mix", songs(3));
    assert.match(playlists.save("mix", songs(1))!, /already/);
    assert.equal(playlists.songs("mix")?.length, 3);

    assert.equal(playlists.save("mix", songs(1, "New"), true), undefined);
    assert.deepEqual(playlists.songs("mix")?.map(({ title }) => title), ["New 0"]);
    assert.equal(playlists.list().length, 1);
  });

  it("refuses bad names and sizes", () => {
    assert.match(playlists.save("  ", songs(1))!, /name/);
    assert.match(playlists.save("a".repeat(51), songs(1))!, /50 characters/);
    assert.match(playlists.save('my "mix"', songs(1))!, /quote/);
    assert.match(playlists.save("mix", [])!, /no song/i);
    assert.match(playlists.save("mix", songs(501))!, /500 songs/);
    assert.deepEqual(playlists.list(), []);
    assert.equal(playlists.save("a".repeat(50), songs(500)), undefined);
  });

  it("keeps at most 50 playlists, replacing one of them still works", () => {
    for (let i = 0; i < 50; i++) assert.equal(playlists.save(`mix ${i}`, songs(1)), undefined);
    assert.match(playlists.save("one more", songs(1))!, /50 playlists/);
    assert.match(playlists.save("one more", songs(1), true)!, /50 playlists/);
    assert.equal(playlists.save("mix 1", songs(2), true), undefined);
    assert.equal(playlists.list().length, 50);
  });

  it("belongs to one guild, and goes with it", () => {
    playlists.save("mix", songs(2));
    assert.deepEqual(new PlaylistList(store, "g2").list(), []);
    assert.equal(new PlaylistList(store, "g2").remove("mix"), false);

    store.removeGuild("g1");
    assert.equal(store.db.prepare("SELECT COUNT(*) AS n FROM playlist_song").get()!.n, 0);
  });

  it("does not know a playlist never saved", () => {
    assert.equal(playlists.songs("mix"), undefined);
    assert.equal(playlists.remove("mix"), false);
  });
});
