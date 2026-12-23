# Shuffle, seek and saved playlists

Approved on 2026-12-23.

## Why

A server plays the same songs again and again. Today the queue is only in memory, so each song has to be found and
added again, always in the same order, and a song can only be played from its start.

## What

- `music shuffle`: shuffles the queue once. The song playing stays.
- `music seek <time>`: takes `90`, `1:30` or `1:02:03`. A time that cannot be read, or past the length of the song, is
  refused. Seeking a paused song resumes it. When the song cannot be seeked, the reason is told and it keeps playing.
- `music playlist save <name> [link] [replace]`: saves the song playing and the queue, or the songs of the link. A name
  already used is refused, unless `replace` is on.
- `music playlist play <name>`: adds every song at the end of the queue, and joins the voice channel like `music add`.
- `music playlist list`, `show <name>` and `remove <name>`. The names are suggested while typing.
- Everyone can save a new playlist and play one. Replacing and removing need Manage Server on Discord.
- At most 50 playlists in a server and 500 songs in a playlist. Past them, the save is refused with the reason.
- Web panel: a shuffle button, the time of the song playing with a field to seek, and a playlist section to save, play
  and remove. The console runs the same commands.

## Constraints

- The playlists belong to a server and are removed with it. The tables are a new migration step (version 6), tried on a
  copy of the database first.
- The commands only read options and reply. The player and the storage do the work, in `src/utils/`.
- Controlling the music keeps the rule of the voice channel being listened to.

## Not included

Other music sources, editing one song inside a saved playlist (play it, change the queue, save it with `replace`), and
sharing playlists between servers.

## Approaches

- **Seek with `startTimeMs` of ytdl-core (picked)**: no FFmpeg and no download of the skipped part. It starts from the
  segment holding the time, so it can be up to about 10 seconds early, and a few videos without a seek index refuse it.
- Seek with FFmpeg: exact, but needs FFmpeg for every song and converts the audio again.
- **Save the title, link and length of each song (picked)**: keeps a queue made by hand.
- Save only a YouTube playlist link: smaller, but cannot keep such a queue.
- Save the audio files: plays without YouTube, but fills the disk.

## Left to the builder

The new audio is loaded before the old one is replaced, so a failed seek does not cut the song. Names keep their
case: `Nhạc Trẻ` and `nhạc trẻ` are two playlists. The suggestions ignore the case, to find both.
