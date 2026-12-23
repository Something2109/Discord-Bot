# Live backup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Back up the running world, by hand and every 30 minutes.

**Architecture:** `WorldSave` holds the saving of the server off while some work runs, and drops the work when the server stops. `WorldService.backup` copies through it when the world runs. `AutoBackup` decides when.

**Tech Stack:** TypeScript, node:fs, mocha.

**Spec:** `docs/superpowers/specs/2026-12-23-minecraft-live-backup-design.md`

## Global Constraints

- `CLAUDE.md`: strict types, at most 500 lines per file and 120 columns, no swallowed error.
- Default interval 30 minutes, 3 automatic backups kept.
- Existing backup folders keep their names; an automatic one ends with `-auto`.

## Review Focus

- The server stops, crashes or is killed during the save or the copy: no partial backup is listed, `save-on` is sent when it can be, the stop backup is still made, the bot does not exit before it (Tasks 1, 2, 3).
- The save never finishes, or the copy fails: saving is turned on again (Task 1).
- A long session: the backups made by hand or on stop are never removed by automatic ones, nor the reverse (Task 2).
- Two backups at once, or a start right after a crash during a copy: refused with a reason (Task 2).
- The settings change live, or nobody plays: no useless copy (Task 3).

---

### Task 1: Hold the saving

**Files:** create `src/utils/mc-server/WorldSave.ts`; modify `Server.ts`, `LogParser.ts` and tests.
**Produces:** `class SaveError extends Error`; `type SaveWorld = <T>(work: (signal: AbortSignal) => Promise<T>) => Promise<T>`; `Server.whileSaved: SaveWorld`.

- [ ] Failing tests: the order `save-off`, `save-all flush`, work, `save-on`; `save-on` after a failed work and after a save that never ends; `SaveError` when not online; `stop()` aborts, sends `save-on` before `stop`; a crash aborts.
- [ ] Implement, `npm test` passes, commit.

### Task 2: Copy the running world

**Files:** modify `src/utils/mc-server/world/{WorldBackups,WorldService}.ts` and tests.
**Produces:** `WorldService.backup(folder, keep, auto = false)`, `Backup.auto: boolean`, a fifth constructor argument `saveWorld?: SaveWorld`.

- [ ] Failing tests: the running world is copied through `saveWorld`; an abort leaves nothing listed nor on the disk and gives the reason; `session.lock` is left out; each kind is pruned apart.
- [ ] Implement, `npm test` passes, commit.

### Task 3: When, and what is shown

**Files:** create `src/utils/mc-server/AutoBackup.ts` and test; modify `Config.ts`, `instance.ts`, `.env.example`, `README.md`, the `world` commands, `src/utils/web/{types,index}.ts`, `web/src/WorldRow.tsx`.
**Produces:** `AutoBackup` with `played()`, `tick(now?)`.

- [ ] Failing tests: due only after the interval, online and played; a player still there counts for the next one; 0 turns it off; a session starts anew after the server was offline.
- [ ] Implement, `npm test` passes, try with a java process locking its files, and the web panel, commit.
