# Word Ranking Periods Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rank by week and month, and limit what is counted with a cooldown and exempt channels and roles.

**Architecture:** `WordList.count` also writes a row per day. `WordRules` stores the cooldown and the exemptions, `countWords` applies them to a message. Discord, the console and the web panel share them.

**Tech Stack:** TypeScript, discord.js 14, node:sqlite, React, mocha.

**Spec:** `docs/superpowers/specs/2026-12-23-word-ranking-periods-design.md`

## Global Constraints

- `CLAUDE.md` and `web/CLAUDE.md`; the migration is tried on a copy of the database first.

## Review Focus

- A database of version 7 with counts: every total is kept, and the periods start empty (Task 1).
- A renamed, removed or re-added word: its days follow the total (Task 1).
- Sunday, Monday, the first of the month, and a week over two months (Task 1).
- A thread of an exempt channel, a deleted channel or role, two channels of one name (Tasks 2, 3).
- A message with one word waiting and another not: only the other is counted and answered (Task 2).

### Task 1: Periods

**Files:** `src/utils/words/period.ts`, `src/utils/database/{Store,Lists}.ts`, `src/utils/web/types.ts`, tests.

**Produces:** `dayKey(date)`, `periodStart(period, now)`, `PERIODS`, `WordList.count(said, userId, now?)`, `WordList.ranking(word?, userId?, period?, now?)`.

- [ ] Failing tests, implementation, suite green, commit.

### Task 2: Cooldown and exemptions

**Files:** `src/utils/database/{WordRules,GuildData}.ts`, `src/utils/words/{Cooldown,countWords}.ts`, `src/events/messageCreate.ts`, tests.

**Produces:** `WordRules` (`cooldown`, `setCooldown`, `exempt`, `addExempt`, `removeExempt`, `isExempt`), `countWords(data, message, now?)` giving the words counted.

- [ ] Failing tests, implementation, suite green, commit.

### Task 3: Commands

**Files:** `src/commands/word-ranking/{ranking,cooldown}.ts`, `src/commands/word-ranking/exempt/*.ts`, `src/utils/discord/targets.ts`, `Command.ts`, `Cli.ts`, `Discord.ts` (the client in the suggestions), README, tests.

- [ ] Failing tests, implementation, suite green, commit.

### Task 4: Web panel

**Files:** `web/src/{Ranking,WordLimits}.tsx`, `web/src/{Words,commands}`, `src/utils/web/{types,index}.ts`, `DiscordInfo.ts`.

- [ ] Build, try at 375 px with a test database, commit.
