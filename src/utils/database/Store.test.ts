import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chatLinks } from "./ChatLinks";
import { WordList } from "./Lists";
import { Autoplay } from "./Autoplay";
import { GamePlans } from "./GamePlans";
import { MinecraftLinks } from "./MinecraftLinks";
import { PlayerDeaths } from "./PlayerDeaths";
import { PlaylistList } from "./Playlists";
import { ReplyChances } from "./ReplyChances";
import { SavedQueues } from "./SavedQueues";
import { SongPlays } from "./SongPlays";
import { SqliteStore, VERSION } from "./Store";
import { VoteSkip } from "./VoteSkip";
import { weeklySummaries } from "./WeeklySummaries";

describe("SqliteStore", () => {
  let folder: string;

  beforeEach(() => (folder = fs.mkdtempSync(path.join(os.tmpdir(), "store-"))));
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  it("keeps the words and counts of version 4, matched as before", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    old.db.exec(`
      ALTER TABLE banned_word DROP COLUMN anywhere;
      ALTER TABLE banned_word DROP COLUMN disguised;
      ALTER TABLE banned_word DROP COLUMN lookalike;
      ALTER TABLE playlist_song DROP COLUMN picture;
      PRAGMA user_version = 4;
      INSERT INTO banned_word (guild_id, word) VALUES ('g1', 'bad');
      INSERT INTO word_count (guild_id, word, user_id, count) VALUES ('g1', 'bad', 'u1', 3);
    `);
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.deepEqual(new WordList(store, "g1").wordList(), [
        { word: "bad", count: 3, anywhere: false, disguised: false, lookalike: false },
      ]);
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
    } finally {
      store.db.close();
    }
  });

  it("adds the playlists to version 5, keeping its words", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    new WordList(old, "g1").add("bad");
    old.db.exec(`
      DROP TABLE playlist_song; DROP TABLE playlist;
      ALTER TABLE banned_word DROP COLUMN lookalike;
      PRAGMA user_version = 5;
    `);
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(new WordList(store, "g1").find("bad"), "bad");
      assert.equal(new PlaylistList(store, "g1").save("mix", [{ url: "https://youtu.be/a", title: "A" }]), undefined);
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
    } finally {
      store.db.close();
    }
  });

  it("adds the chat links to version 6, keeping its playlists", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    new PlaylistList(old, "g1").save("mix", [{ url: "https://youtu.be/a", title: "A" }]);
    old.db.exec(`
      DROP TABLE chat_link;
      ALTER TABLE banned_word DROP COLUMN lookalike;
      ALTER TABLE playlist_song DROP COLUMN picture;
      PRAGMA user_version = 6;
    `);
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(new PlaylistList(store, "g1").find("mix"), "mix");
      chatLinks(store).set("g1", "c1");
      assert.equal(chatLinks(store).get("g1"), "c1");
    } finally {
      store.db.close();
    }
  });

  it("starts the periods of version 7 empty, keeping its totals", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    new WordList(old, "g1").add("bad");
    old.db.exec(`
      DROP TABLE word_day; DROP TABLE word_rule; DROP TABLE word_exempt;
      INSERT INTO word_count (guild_id, word, user_id, count) VALUES ('g1', 'bad', 'u1', 3);
      ALTER TABLE banned_word DROP COLUMN lookalike;
      ALTER TABLE playlist_song DROP COLUMN picture;
      PRAGMA user_version = 7;
    `);
    old.db.close();

    const store = new SqliteStore(file);
    try {
      const words = new WordList(store, "g1");
      assert.deepEqual(words.ranking(undefined, undefined, "month"), []);
      words.count(["bad"], "u1");
      assert.deepEqual(words.ranking(undefined, undefined, "month"), [{ id: "u1", count: 1 }]);
      assert.deepEqual(words.ranking(), [{ id: "u1", count: 4 }]);
    } finally {
      store.db.close();
    }
  });

  it("matches the words of version 9 as before, keeping their options", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    new WordList(old, "g1").add("ngốc", { disguised: true });
    old.db.exec(`
      ALTER TABLE banned_word DROP COLUMN lookalike;
      ALTER TABLE playlist_song DROP COLUMN picture;
      PRAGMA user_version = 9;
    `);
    old.db.close();

    const store = new SqliteStore(file);
    try {
      const words = new WordList(store, "g1");
      assert.deepEqual(words.wordList(), [
        { word: "ngốc", count: 0, anywhere: false, disguised: true, lookalike: false },
      ]);
      assert.deepEqual(words.said("ngoc"), []);
    } finally {
      store.db.close();
    }
  });

  it("keeps the rules of the cooldown command for its new group in version 11", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    old.db.exec(`
      DROP TABLE word_cooldown;
      ALTER TABLE playlist_song DROP COLUMN picture;
      PRAGMA user_version = 10;
      INSERT INTO command_rule (guild_id, code, enabled) VALUES ('g1', 'word-ranking.cooldown', 0);
    `);
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.deepEqual(store.db.prepare("SELECT code, enabled FROM command_rule").all().map((row) => ({ ...row })), [
        { code: "word-ranking.cooldown.*", enabled: 0 },
      ]);
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
    } finally {
      store.db.close();
    }
  });

  it("moves the chances of the words to the chances of version 13, with the rules of their command", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    new WordList(old, "g1").add("bad");
    old.db.exec(`
      DROP TABLE reply_chance;
      CREATE TABLE word_reply_chance (
        guild_id TEXT NOT NULL, word TEXT NOT NULL, percent INTEGER NOT NULL, PRIMARY KEY (guild_id, word)
      );
      ALTER TABLE playlist_song DROP COLUMN picture;
      PRAGMA user_version = 12;
      INSERT INTO word_reply_chance (guild_id, word, percent) VALUES ('g1', 'bad', 30);
      INSERT INTO command_rule (guild_id, code, enabled) VALUES ('g1', 'word-ranking.reply.chance', 0);
    `);
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(new ReplyChances(store, "g1").of(["bad"], "u1"), 30);
      assert.deepEqual(store.db.prepare("SELECT code FROM command_rule").all().map((row) => row.code), [
        "word-ranking.chance.*",
      ]);
      const table = store.db.prepare("SELECT name FROM sqlite_master WHERE name = 'word_reply_chance'").get();
      assert.equal(table, undefined);
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
    } finally {
      store.db.close();
    }
  });

  it("adds the saved queues to version 15, keeping its playlists", () => {
    const file = path.join(folder, "queues.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    new PlaylistList(old, "g1").save("mix", [{ url: "u", title: "T" }]);
    old.db.exec(`
      DROP TABLE saved_queue;
      ALTER TABLE playlist_song DROP COLUMN picture;
      PRAGMA user_version = 15;
    `);
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
      assert.equal(new PlaylistList(store, "g1").list().length, 1);
      assert.equal(new SavedQueues(store).all().size, 0);
    } finally {
      store.db.close();
    }
  });

  it("keeps the songs of the playlists of version 16, without a picture", () => {
    const file = path.join(folder, "pictures.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    new PlaylistList(old, "g1").save("mix", [{ url: "u", title: "T", length: 5 }]);
    old.db.exec("ALTER TABLE playlist_song DROP COLUMN picture; PRAGMA user_version = 16;");
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
      const songs = new PlaylistList(store, "g1").songs("mix");
      assert.deepEqual(songs, [{ url: "u", title: "T", length: 5, picture: undefined }]);
    } finally {
      store.db.close();
    }
  });

  it("adds the weekly summaries to version 17", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    old.db.exec("DROP TABLE weekly_summary; PRAGMA user_version = 17;");
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
      assert.deepEqual(store.guildIds, ["g1"]);
      assert.deepEqual(weeklySummaries(store).list(), []);
    } finally {
      store.db.close();
    }
  });

  it("adds the deaths to version 18", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    old.db.exec("DROP TABLE player_death; PRAGMA user_version = 18;");
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
      assert.deepEqual(store.guildIds, ["g1"]);
      assert.deepEqual(new PlayerDeaths(store).between("g1", 0, 1), []);
    } finally {
      store.db.close();
    }
  });

  it("adds the songs played to version 19", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    old.db.exec("DROP TABLE song_play; PRAGMA user_version = 19;");
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
      assert.deepEqual(store.guildIds, ["g1"]);
      assert.equal(new SongPlays(store).count("g1"), 0);
    } finally {
      store.db.close();
    }
  });

  it("adds the plans to version 20", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    old.db.exec("DROP TABLE game_plan_player; DROP TABLE game_plan; PRAGMA user_version = 20;");
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
      assert.deepEqual(store.guildIds, ["g1"]);
      assert.deepEqual(new GamePlans(store).list("g1"), []);
    } finally {
      store.db.close();
    }
  });

  it("adds autoplay to version 21, off", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    old.db.exec("DROP TABLE autoplay; PRAGMA user_version = 21;");
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
      assert.deepEqual(store.guildIds, ["g1"]);
      assert.equal(new Autoplay(store).get("g1"), undefined);
    } finally {
      store.db.close();
    }
  });

  it("adds the players of the users to version 22", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    old.db.exec("DROP TABLE minecraft_link; PRAGMA user_version = 22;");
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
      assert.deepEqual(store.guildIds, ["g1"]);
      assert.deepEqual(new MinecraftLinks(store).list("g1"), []);
    } finally {
      store.db.close();
    }
  });

  it("adds the votes to skip to version 23, off", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.addGuild("g1");
    old.db.exec("DROP TABLE vote_skip; PRAGMA user_version = 23;");
    old.db.close();

    const store = new SqliteStore(file);
    try {
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
      assert.deepEqual(store.guildIds, ["g1"]);
      assert.equal(new VoteSkip(store).isOn("g1"), false);
    } finally {
      store.db.close();
    }
  });

  it("adds the last worlds to version 13", () => {
    const file = path.join(folder, "bot.sqlite");
    const old = new SqliteStore(file);
    old.db.exec(`
      DROP TABLE IF EXISTS last_world;
      ALTER TABLE playlist_song DROP COLUMN picture;
      PRAGMA user_version = 13;
    `);
    old.db.close();

    const store = new SqliteStore(file);
    try {
      store.db.prepare("INSERT INTO last_world (guild_id, world) VALUES ('', 'w1')").run();
      assert.deepEqual({ ...store.db.prepare("SELECT guild_id, world FROM last_world").get() }, {
        guild_id: "",
        world: "w1",
      });
      assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, VERSION);
    } finally {
      store.db.close();
    }
  });
});
