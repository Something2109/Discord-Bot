# Minecraft chat bridge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Join a Discord channel and the chat of the Minecraft server, both ways.

**Architecture:** `parseLine` reads chat and deaths, `Server` tells them and can write chat. `ChatBridge` in `src/utils/mc-server/` links both sides with injected dependencies, so it is tested without Discord. The links are in SQLite.

**Tech Stack:** TypeScript, discord.js 14, node:sqlite, mocha.

**Spec:** `docs/superpowers/specs/2026-12-23-minecraft-chat-bridge-design.md`

## Global Constraints

- `CLAUDE.md`: strict types, SQL only in `src/utils/database/`, commands only read options and reply.
- At most 256 characters go to the game, 2000 in one Discord message.
- Never start a second bot with the real token, nor accept the Minecraft EULA, to test.

## Review Focus

- A player typing a fake join, death, `@everyone`, markdown or a link: shown as typed, no ping (Tasks 1, 3).
- Discord text with quotes, backslashes, new lines, `§` or a command: one line of plain text in the game (Task 2).
- A channel deleted or refusing the bot: logged, the server and the other links go on (Task 3).
- The server stopped, or running a world of another guild: nothing crosses (Task 3).
- Many lines at once: few messages, none lost, none over 2000 characters (Task 3).

---

### Task 1: Read chat and deaths

**Files:** `src/utils/mc-server/LogParser.ts`, `LogParser.test.ts`.
**Produces:** `ServerEvent` also `{ type: "chat"; player; text }` and `{ type: "death"; player; text }` (the whole sentence).

- [ ] Failing tests: `<Steve> hi`, `[Not Secure] <Steve> hi`, the Paper prefix; deaths such as `Steve was slain by Zombie`, `Steve fell from a high place`, `Steve drowned`, `Steve tried to swim in lava`. Not events: `Steve moved too quickly! 1,2,3`, `[Steve] <Alex> hi`, `System chat: Steve drowned`; `<Steve> Alex drowned` is chat of Steve.
- [ ] Implement, `npm test` passes, commit.

### Task 2: Chat of the server

**Files:** `src/utils/mc-server/Server.ts`, `ServerConfig.ts` and their tests.
**Produces:** `Server.onChat?: (event: GameEvent) => void` with `GameEvent = Exclude<ServerEvent, { type: "done" }>`; `Server.chat(author: string, text: string): boolean`.

- [ ] Failing tests: chat, join, leave and death of an online player reach `onChat`, a death of an unknown name does not. `chat('A"b', 'x\n/stop §c\\ ế')` writes exactly one line starting with `tellraw @a `, only ASCII, whose JSON gives back `[Discord] A"b: x /stop c\ ế`; false without a player or when offline. The java arguments have `-Dstdout.encoding=UTF-8` and `-Dstderr.encoding=UTF-8` before `-jar`.
- [ ] Implement, `npm test` passes, commit.

### Task 3: The bridge and its links

**Files:** create `src/utils/database/ChatLinks.ts`, `src/utils/mc-server/ChatBridge.ts` and tests; modify `Store.ts` (version 7), `Database.ts`.
**Produces:** `chatLinks(store): ChatLinkStore` with `get(guildId)`, `list(): { guildId; channelId }[]`, `set(guildId, channelId)`, `remove(guildId)`; `ChatBridge` with `fromGame(event)`, `flush()`, `fromDiscord({ guildId, channelId, author, text })`.

- [ ] Failing tests for the links (replaced, removed with the guild, version 6 file upgraded) and for each line of the Review Focus.
- [ ] Implement, `npm test` passes, try the migration on a copy of the database, commit.

### Task 4: Command and events

**Files:** create `src/commands/mc-server/chat.ts`, its test; modify `instance.ts`, `src/events/{ready,messageCreate}.ts`, `README.md`.

- [ ] Failing tests: links and unlinks the channel, refuses a channel the bot cannot write in, needs `ManageGuild`, only on Discord. A Discord message becomes text with names instead of mentions, `[image]` and `[file]`.
- [ ] Implement, `npm test` passes, commit.
