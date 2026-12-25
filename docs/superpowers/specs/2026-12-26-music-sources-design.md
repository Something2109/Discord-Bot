# Music sources: one interface, YouTube and SoundCloud

Status: approved by the owner on 2026-12-26.

## Why

The player only plays YouTube, and it calls the YouTube code directly. The owner wants more sources, starting with
SoundCloud, and a player that depends only on one shared interface, so a new source never touches the player.

## Goals

- One type, `MusicSource`, that every source implements. `Player` imports that type and the list of sources, never
  a source itself.
- YouTube moves behind the interface, with no change seen by the users.
- SoundCloud links play: a track, a playlist (a set), with seeking.
- The songs saved before (queue, playlists in the database) keep playing: a song stays `{ url, title, length }`, and
  its source is found from its link.

## Non-goals

- Spotify, Apple Music, direct audio files, Discord attachments: later sources, which this design must allow.
- Searching SoundCloud by words: words still search YouTube.
- A SoundCloud account: the library finds a client id itself.

## Approaches

1. `soundcloud.ts`, maintained (last release March 2026), finds the client id itself, has tracks, playlists and
   streams. One more dependency, which breaks when SoundCloud changes until the library is updated. **Chosen by
   the owner.**
2. Hand-written: scrape the client id and call the API v2. No dependency, but the bot keeps up with SoundCloud
   itself and plays its HLS streams through FFmpeg by hand.
3. `play-dl`: YouTube, SoundCloud and Spotify in one, but unmaintained since 2023. Ruled out.

## Design

`src/utils/music/sources/`:

- `MusicSource.ts`: the type.

  ```ts
  type MusicSource = {
    /** Shown to the users, like "YouTube". */
    name: string;
    /** True if the link is of this source. */
    handles(link: string): boolean;
    /** The songs of a link of this source: one, or those of a playlist. */
    find(link: string): Promise<AudioInfo[]>;
    /** The audio of a song, from a second of it when given. */
    stream(song: AudioInfo, startSeconds?: number): Promise<{ stream: Readable; opus: boolean }>;
  };
  ```

  Plus a `Search` type, `(words: string) => Promise<AudioInfo[]>`, for the source that words go to.
- `youtube.ts`: today's `Youtube.ts` behind the type, with its search.
- `soundcloud.ts`: SoundCloud behind the type.
- `index.ts`: the list of sources, the search of words, and `sourceOf(link)`.

`Player` gets the list in its constructor (the tests give fakes), and:

- `find(text)`: the source that handles the link, else the search of words. A link no source handles is searched
  as words, like today.
- `start` and `seek`: `sourceOf(song.url).stream(song, seconds)`. A song whose link no source handles any more
  fails like a song that cannot load, and the queue goes on.

SoundCloud:

- Links: `soundcloud.com/<user>/<track>`, `soundcloud.com/<user>/sets/<set>`, `on.soundcloud.com/...` (the short
  links of the app) and `m.soundcloud.com`. A song keeps the `https://soundcloud.com/...` link.
- A track that cannot be streamed (Go+ only, blocked in the country) is left out of a playlist, and gives the reason
  for a single link.
- The audio goes through FFmpeg (`ffmpeg-static`, already there) from the stream link of the track, with `-ss` for
  a seek; `opus` is false.
- The length is in seconds, like YouTube.

## Errors

- A source that fails throws, as today: `music add` tells why, and the queue goes on after a song that cannot load.
- A source failing at the start of the bot (a library that cannot load) must not stop the bot: the other sources
  still play.

## Left to the builder

- How the FFmpeg process is started and stopped with the stream (killed when the song is skipped or stopped).
- How the SoundCloud client is shared (one for the bot, like YouTube).
- The names of the files, within the folder above.
- The tests: each source behind fakes of its library; the player with fake sources; the links each source takes.
