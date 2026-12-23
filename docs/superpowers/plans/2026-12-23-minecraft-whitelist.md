# Whitelist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Manage the whitelist from Discord, the console and the web panel, with the real results.

**Architecture:** `ServerAnswers` sends a command and waits for the line answering it. `Whitelist` uses it to change the list, and reads the list from the files of the server.

**Tech Stack:** TypeScript, discord.js 14, React, mocha.

**Spec:** `docs/superpowers/specs/2026-12-23-minecraft-whitelist-design.md`

## Global Constraints

- `CLAUDE.md` and `web/CLAUDE.md`.
- A name is 1 to 16 letters, digits, `_` and `.`; `off` never runs from Discord.

## Review Focus

- A player writing an answer in the chat, or the server answering another command: never taken for the result (Task 1).
- Two changes at once, no answer, or the server stopping meanwhile: each gets its own result or a reason (Task 1).
- `whitelist.json` missing, empty, damaged or huge: the list says so, the web panel still loads (Tasks 1, 2).
- A name with a space, a new line, a selector or a second command: refused before it is sent (Task 1).
- `off` on Discord, by command, `cmd`, button or menu: refused (Task 2).

---

### Task 1: Ask the server

**Files:** create `src/utils/mc-server/{ServerAnswers,Whitelist}.ts` and tests; modify `LogParser.ts`, `Server.ts`, `instance.ts`.
**Produces:** `Server.ask(command: string, answer: RegExp): Promise<RegExpMatchArray>` rejecting with `AnswerError`; `Whitelist` with `info(): WhitelistInfo`, `add(name)`, `remove(name)`, `turn(on)`, each giving the text to show.

- [ ] Failing tests for the results and each Review Focus line.
- [ ] Implement, `npm test` passes, commit.

### Task 2: Commands and web panel

**Files:** create `src/commands/mc-whitelist/{_group,add,remove,list,on,off}.ts`, its test, `web/src/Whitelist.tsx`; modify `src/utils/web/{types,index}.ts`, `web/src/{App,commands}`, `README.md`.

- [ ] Failing tests: the permission and surfaces of each command, the text of the list with 0, 1 and 1000 players.
- [ ] Implement, `npm test` passes, try with a java process and in the browser at 375 px, commit.
