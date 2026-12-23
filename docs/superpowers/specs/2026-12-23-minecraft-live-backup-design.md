# Backing up the world while the server runs

Approved on 2026-12-23. Second of three Minecraft parts, after the chat bridge and before the whitelist.

## Why

The world is only backed up when the server stops cleanly. After a crash in a long session, the whole session has no
backup, and backing up by hand is refused while the server runs.

## What

- Every 30 minutes, the running world is backed up if someone played since the last time. `mc.backup_interval` changes
  it live, 0 turns it off. `mc.backups` at 0 still means only by hand, so it turns it off too.
- The 3 newest automatic backups of a world are kept, apart from the others: a long session never pushes out the
  backups made by hand or when the server stops.
- `world backup` and the web panel also work while the server runs. Restoring still needs the server stopped.
- Automatic backups are only logged; a failure is also told in the channel of the server.

## Safety

- The bot sends `save-off` and `save-all flush`, waits for the server to say it saved, copies, then sends `save-on`,
  also when the copy fails.
- A server stopping or crashing drops the copy being made. A clean stop turns saving on again first, and its own backup
  waits for the dropped one to be cleaned.
- `session.lock` is left out: the running server locks it, and makes it again.

## Approaches

- **Whole copies (picked)**: as today, simple to restore. Each takes the size of the world.
- Only what changed: less disk, but harder to restore and easier to break.
- Counting the automatic ones in the 5 of `mc.backups`: no more disk, but a session of 2.5 hours removes all the others.
