# Shuffle, seek and saved playlists Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Shuffle the queue, seek in the song playing, and save playlists for each server, from Discord, the console and the web panel.

**Architecture:** `Player` gets the queue and seek work, a new `PlaylistList` in `src/utils/database/` the storage, and thin command files use both. The web panel sends the same command lines and reads two new parts of its state.

**Tech Stack:** TypeScript, @discordjs/voice, @distube/ytdl-core 5 (`startTimeMs`), node:sqlite, React, mocha.

**Spec:** `docs/superpowers/specs/2026-12-23-music-shuffle-seek-playlists-design.md`

## Global Constraints

- Follow `CLAUDE.md` and `web/CLAUDE.md`: strict types, at most 500 lines per file, SQL only in `src/utils/database/`.
- At most 50 playlists in a server, 500 songs in a playlist, and (builder's call) 50 characters in a name.
- Replacing and removing need Manage Server on Discord; the console and the web panel are the owner.
- No new dependency. Run `npm ci` first: this worktree has no `node_modules`.
- `npm test` compiles then runs every test. For one suite: `npm run compile`, then `npx mocha -g "<name>"`.

## Review Focus

- Seeking while the song is skipped, stopped or ends: the late audio is dropped, never played over the next song (Task 2).
- YouTube failing only once the audio is read: the song keeps playing and the reason is told (Task 2).
- Names differing in case, like `Nhạc Trẻ` and `nhạc trẻ`: two playlists. The same name in another Unicode form: one (Task 3).
- Playing an unknown playlist: refused before the bot joins the voice channel (Task 4).
- Replacing without Manage Server: refused before YouTube is asked, the old playlist kept (Task 4).

---

### Task 1: Shuffle the queue

**Files:** Modify `src/utils/music/Player.ts`, `src/commands/music/_group.ts`; create `src/commands/music/shuffle.ts`; test `src/utils/music/Player.test.ts`, `src/commands/music/_group.test.ts`.

**Produces:** `Player.shuffle(): number` (songs shuffled).

- [ ] **Step 1: Failing test** "shuffles the queue once, keeping the song playing and every song": with `playing` A and a queue of 50, `shuffle()` returns 50, `current` is still A, the titles sorted are the same and their order is not.
- [ ] **Step 2:** Run `npx mocha -g "shuffles the queue"`. Expected: the compile fails, `shuffle` does not exist.
- [ ] **Step 3:** Implement with Fisher-Yates on a copy, then assign it to `queue`.
- [ ] **Step 4:** Add the command: `before: sameChannel`, returns `queuePage` with the description `Shuffled <n> songs. <page description>`, or `The queue is empty`. Add `{ label: "🔀 Shuffle", command: "music shuffle", disabled: queue.length < 2 }` to the buttons of `queuePage`, before Panel, and update its test. `panel` keeps its 5 buttons, one row.
- [ ] **Step 5:** `npm test` passes. Commit `shuffle the queue of the music`.

### Task 2: Seek in the song playing

**Files:** Create `src/utils/music/time.ts`, `src/utils/music/time.test.ts`, `src/commands/music/seek.ts`; modify `Player.ts`, `Youtube.ts`, `_group.ts` and their tests.

**Produces:**
- `parseTime(text: string): number | undefined` and `formatTime(seconds: number): string`
- `Youtube.source(url: string, startSeconds?: number)`, passing `startTimeMs` only when given
- `Player.seek(seconds: number): Promise<void>`, throwing an `Error` with the reason
- `Player.position: number | undefined`, seconds into the song playing

- [ ] **Step 1: Failing tests** for time: `"90"` is 90, `"1:30"` is 90, `"1:02:03"` is 3723, `"0"` is 0; `""`, `"abc"`, `"-5"`, `"1:75"`, `"1:2:3:4"` are undefined. `formatTime(90)` is `"1:30"`, `formatTime(3723)` is `"1:02:03"`, `formatTime(0)` is `"0:00"`.
- [ ] **Step 2: Failing tests** for the player, with the `audioDownloader` faked as in the present tests and `AudioPlayer.prototype.play` stubbed:
  - "seeks from the asked time without announcing the song again": `source` gets `(url, 90)`, nothing is sent, `position` is 90 when the new resource has played 0 ms.
  - "refuses a time past the end": length `"61"`, `seek(61)` rejects with `/1:01/`, `source` is not called.
  - "refuses to seek without a song, or while it loads".
  - "keeps the song when the audio cannot be read": the stream is destroyed with an error, `seek` rejects with it, `play` is not called and `current` is the same.
  - "drops the late audio of a seek when the song was skipped, stopped or started again": the stream is destroyed, `play` is not called.
- [ ] **Step 3:** Run both suites. Expected: they fail.
- [ ] **Step 4:** Implement. `seek` loads the new audio while the old one plays. ytdl-core reports a video that cannot be seeked on the stream, not from `download`, so await its first `readable` (`events.once` rejects on `error`) before `super.play`. A `seeking` token, cleared by `play`, `skip`, `stop` and a newer `seek`, tells if the audio is still wanted. An `offset` in seconds is set by `seek` and is 0 in `start`; `position` is `offset + resource.playbackDuration / 1000`. `onPlaying` stays silent for a seek.
- [ ] **Step 5:** Add the command: required string option `time` ("Like 90, 1:30 or 1:02:03"), `before: joinVoice` as `skip` has. Replies are `panel(...)` with `Playing from <time>`, `Give a time like 90, 1:30 or 1:02:03`, or `Cannot seek: <reason>`. In `panel`, add ` (<position> / <length>)` to the first field name when the position is known, and test it.
- [ ] **Step 6:** `npm test` passes. Then, from a script in the scratchpad, call the compiled `Youtube.source(<a public video>, 60)` and demux it with `prism.opus.WebmDemuxer`: packets come out. If YouTube cannot be reached, report it as not checked.
- [ ] **Step 7:** Commit `seek in the song playing`.

### Task 3: Keep the playlists in the database

**Files:** Create `src/utils/database/Playlists.ts`, `src/utils/database/Playlists.test.ts`; modify `Store.ts`, `Store.test.ts`, `GuildData.ts`, `src/utils/web/types.ts`.

**Produces:**
- in `types.ts`: `PlaylistInfo = { name: string; count: number; length: number }`, the length in seconds
- `GuildData.playlists: PlaylistList` with `list(): PlaylistInfo[]` (by name), `find(name): string | undefined` (the name as saved), `songs(name): AudioInfo[] | undefined`, `save(name, songs, replace?): string | undefined` (why it is refused), `remove(name): boolean`

- [ ] **Step 1: Failing tests**, on `:memory:` as `Lists.test.ts` does:
  - saved songs come back in order with title, link and length, a text length as a number and a missing one as undefined;
  - `Nhạc Trẻ` and `nhạc trẻ` are saved, replaced and removed apart; the NFD form finds the NFC one; saving a used name is refused, and with `replace` leaves only the new songs;
  - refused: a blank name, 51 characters, no songs, 501 songs, a 51st playlist; replacing one of 50 is accepted;
  - another guild sees none, and `removeGuild` leaves no row in `playlist_song`.
- [ ] **Step 2: Failing test** in `Store.test.ts`: a version 5 file keeps its words, reaches `user_version` 6 and can save a playlist. The present version 4 test now expects 6.
- [ ] **Step 3:** Run them. Expected: they fail.
- [ ] **Step 4:** Add migration version 6 in the style of the others, with `CREATE TABLE IF NOT EXISTS`:

```sql
CREATE TABLE playlist (
  id INTEGER PRIMARY KEY,
  guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
  name TEXT NOT NULL, -- in NFC, with its case
  UNIQUE (guild_id, name)
);
CREATE TABLE playlist_song (
  playlist_id INTEGER NOT NULL REFERENCES playlist(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  length INTEGER,
  PRIMARY KEY (playlist_id, position)
);
```

- [ ] **Step 5:** Implement `PlaylistList`. `save` trims the name, turns it into NFC and writes in one transaction.
- [ ] **Step 6:** `npm test` passes. Copy `database/bot.sqlite` of the main checkout to the scratchpad and open the copy with the compiled `SqliteStore`: the row counts of the old tables are unchanged. Never open the original. If there is none, report it.
- [ ] **Step 7:** Commit `keep the playlists of each server in the database`.

### Task 4: The playlist commands

**Files:** Create `src/commands/music/playlist/{_group,save,play,list,show,remove}.ts` and `_playlist.test.ts`; modify `Player.ts`, `README.md`.

**Consumes:** `PlaylistList` (Task 3), `formatTime` (Task 2). **Produces:** `Player.find(text: string): Promise<AudioInfo[]>` (asks YouTube, changes nothing) and `Player.enqueue(songs: AudioInfo[]): void` (adds them, starts if nothing plays); `Player.add` uses both.

- [ ] **Step 1: Failing tests**, running the commands with a temporary `Database.use` folder and a faked context:
  - `save` keeps the song playing first, then the queue; with nothing playing and no link it is refused;
  - `save` with a link keeps the found songs and leaves the queue alone;
  - on Discord without Manage Server, `replace` on a used name is refused, `Player.find` is not called and the old songs stay; it is allowed for a new name, and on the console;
  - `play` of an unknown name replies `No playlist named <name>` and `connection.connect` is not called; of a known one it adds the songs in order after the queue;
  - `remove` declares `permission: "ManageGuild"`.
- [ ] **Step 2:** Run `npx mocha -g "playlist"`. Expected: they fail.
- [ ] **Step 3:** Implement. Options: `save` has `name`, `link`, `replace` (boolean); `play` and `remove` have `name`; `show` has `name`, `page` (integer). `name` is required, and suggested by `suggestPlaylists` of `_group.ts`, ignoring the case, in all but `save`. `play.before` checks the name, then calls `joinVoice`. `list` shows the count and total length of each, with a menu running `music playlist play` with `newMessage: true`. `show` has pages of `PAGE_SIZE` like `queuePage`, turned with the `page` option, so no page button is made when the command line would pass the 100 characters of a Discord id.
- [ ] **Step 4:** Describe shuffle, seek and the playlists in the music part of `README.md`, with who can replace and remove, the limits, and that a seek may start up to 10 seconds early.
- [ ] **Step 5:** `npm test` passes. Commit `save, play and manage the playlists of a server`.

### Task 5: The web panel

**Files:** Create `web/src/SeekBar.tsx`, `web/src/Playlists.tsx`; modify `web/src/{commands.ts,Music.tsx,NowPlaying.tsx,SongQueue.tsx}`, the stylesheet if needed, `src/utils/web/{types,index}.ts`, `src/utils/music/MusicManager.ts` and its test.

**Produces:** `MusicInfo.position?: number` and `PanelState.playlists?: PlaylistInfo[]`, both filled by the bot. The playlists are there even when nothing was played since the bot started.

- [ ] **Step 1: Failing test**: `MusicManager.state` gives `position`, undefined without a song. Run it, see it fail, then fill both fields.
- [ ] **Step 2:** `SeekBar`: the position and length, and a form with a text input (label "Seek to", placeholder `1:30`) sending `music seek`. It shows the position of the last state, refreshed every 5 seconds, without a timer of its own.
- [ ] **Step 3:** A `🔀 Shuffle` button by the queue title, disabled under 2 songs or while busy.
- [ ] **Step 4:** `Playlists` inside `Music`: a form with name, optional link and a "Replace" checkbox; each playlist with count, length, Play and Remove (`danger`, asks to confirm); `No playlist saved.` when empty. The save button is not `primary`-styled twice in one form.
- [ ] **Step 5:** `npm test` passes. Open the panel in a browser with a copy of the database: empty, saved, refused and error states, at 375 px and on desktop.
- [ ] **Step 6:** Commit `shuffle, seek and manage the playlists on the web panel`.
