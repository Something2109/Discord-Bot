# Word matching options Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let each banned word also match inside other words (`anywhere`) or when stretched or split (`disguised`), and match accented letters in any Unicode form.

**Architecture:** A pure function `findWords` turns the tracked words and a message into the words said. `WordList` stores the two options and calls it; the commands and the web panel only read and set options. A match no longer equals its word, so the regex has one capture group per word and the group tells which one matched.

**Tech Stack:** TypeScript, `node:sqlite`, discord.js, React, mocha.

**Spec:** `docs/superpowers/specs/2026-12-23-word-match-anywhere-design.md`

## Global Constraints

- The rules of `CLAUDE.md` and `web/CLAUDE.md`: strict types, 500 lines per file, comments only say why, a shape is declared once.
- Both options default to `false`; words already saved keep matching as before.
- Database change is migration step 5 only; never edit an older step.
- User-facing text is in English. No new dependency.
- Run `npm ci` once before Task 1: the worktree has no `node_modules`.
- One test file: `npm run compile`, then `npx mocha --spec dist/<path>.test.js`. All: `npm test`.

## Review Focus

- A word saved in NFD by an older version: still found, counted, edited and removed when typed in NFC (Task 2).
- A 4000-character message of repeated letters or symbols: matched in under 200 ms (Task 1).
- A word with symbols or spaces, like `c++` or `đồ ngu`, with `disguised` on: still matches itself (Task 1).
- Renaming a word to itself, as the web panel does to change an option: works, and keeps counts and bindings (Task 2).
- An unquoted phrase in the console `word add`: refused with the usage, nothing is added (Task 3).

---

### Task 1: Find the words said in a message

**Files:**
- Modify: `src/utils/web/types.ts` (next to `Ranking`)
- Create: `src/utils/words/findWords.ts`
- Test: `src/utils/words/findWords.test.ts`

**Interfaces:**
- Produces, in `types.ts`:
  - `type WordOptions = { anywhere: boolean; disguised: boolean }`
  - `type TrackedWord = WordOptions & { word: string; count: number }`
- Produces, in `findWords.ts`:
  - `wordKey(word: string): string`, the NFC lower case form used to compare words
  - `findWords(tracked: Omit<TrackedWord, "count">[], text: string): string[]`, the `word` of each match exactly as given in `tracked`, in message order, repeats included

- [ ] **Step 1: Write the failing tests**

```ts
const said = (text: string, ...words: [string, Partial<WordOptions>?][]) =>
  findWords(words.map(([word, options]) => ({ word, anywhere: false, disguised: false, ...options })), text);
const anywhere = { anywhere: true };
const disguised = { disguised: true };

it("finds whole words only by default", () => {
  assert.deepEqual(said('Bad, not badge. "BAD"', ["bad"]), ["bad", "bad"]);
  assert.deepEqual(said("đm thật, không phải đmx", ["đm"]), ["đm"]);
  assert.deepEqual(said("i like c++ a lot, axb", ["c++"], ["a.b"]), ["c++"]);
  assert.deepEqual(said("anything"), []);
});
it("finds a word inside another with anywhere", () => {
  assert.deepEqual(said("vãilồn badge", ["vãi", anywhere], ["bad"]), ["vãi"]);
});
it("tries the longer word first, whatever the order", () => {
  assert.deepEqual(said("vãilồn", ["vãi", anywhere], ["vãilồn"]), ["vãilồn"]);
  assert.deepEqual(said("vãilồnx", ["vãi", anywhere], ["vãilồn"]), ["vãi"]);
});
it("finds stretched and split words with disguised", () => {
  for (const text of ["vãi", "vãiiii", "VÃI", "v ã i", "v.ã.i", "v\u200bãi", "v...ã i"])
    assert.deepEqual(said(text, ["vãi", disguised]), ["vãi"], text);
  for (const text of ["v....ãi", "v\nãi", "vãilồn", "vai"])
    assert.deepEqual(said(text, ["vãi", disguised]), [], text);
});
it("needs every repeated letter of a disguised word", () => {
  assert.deepEqual(said("god", ["good", disguised]), []);
  assert.deepEqual(said("good", ["god", disguised]), ["god"]);
});
it("combines both options", () => {
  assert.deepEqual(said("la nam", ["an", disguised]), []);
  assert.deepEqual(said("la nam", ["an", { ...anywhere, ...disguised }]), ["an"]);
});
it("keeps the symbols and spaces of a disguised word", () => {
  assert.deepEqual(said("c++, đồ nguuu", ["c++", disguised], ["đồ ngu", disguised]), ["c++", "đồ ngu"]);
});
it("compares accents in any Unicode form, returning the word as saved", () => {
  assert.deepEqual(said("vãi".normalize("NFD"), ["vãi"]), ["vãi"]);
  assert.deepEqual(said("vãi", ["vãi".normalize("NFD")]), ["vãi".normalize("NFD")]);
});
it("stays fast on long messages", () => {
  const both = { ...anywhere, ...disguised };
  const start = Date.now();
  for (const text of ["a".repeat(4000), "ab ".repeat(1333), "-.".repeat(2000)])
    said(text, ["aaaaaaab", both], ["ababababc", both], ["-.".repeat(20) + "x", both]);
  assert.ok(Date.now() - start < 200);
});
```

- [ ] **Step 2: Run `npm run compile`.** Expected: FAIL, `findWords` not found.

- [ ] **Step 3: Add the types and implement `wordKey` and `findWords`**

Normalize the text to NFC and match with flags `giu`. Sort the words by descending length of `wordKey`, join one capture group per word with `|`, and return the word of the only defined group. Return `[]` without words. Reuse the escaping and the `\p{L}\p{N}` boundaries of `buildBannedRegex`; `anywhere` leaves out the boundaries of that word only.

The pattern of a disguised word, chosen so that it cannot backtrack exponentially:

```ts
// Between two letters: a few symbols or spaces, on the same line
const GAP = "[^\\p{L}\\p{N}\\n]{0,3}";
```

Split the key into runs of the same character. A letter or digit `c` repeated `n` times becomes `c(?:GAPc){n-1,}`. Any other character is escaped and kept literally, `n` times. Put `GAP` only between two adjacent letter or digit runs, never next to a symbol.

- [ ] **Step 4: Compile and run `dist/utils/words/findWords.test.js`.** Expected: PASS.

- [ ] **Step 5: Commit** the three files: `find the banned words inside other words, stretched or split`

---

### Task 2: Save the options of each word

**Files:**
- Modify: `src/utils/database/Store.ts`, `src/utils/database/Lists.ts`, `src/events/messageCreate.ts`, `src/utils/web/types.ts`, `src/commands/word-ranking/word/edit.ts` (only its call of `rename`)
- Test: create `src/utils/database/Store.test.ts`; modify `src/utils/database/Lists.test.ts`

**Interfaces:**
- Consumes: `WordOptions`, `TrackedWord`, `wordKey`, `findWords`
- Produces, on `WordList`:
  - `find(word: string): string | undefined`, the saved spelling, compared by `wordKey`
  - `add(word: string, options?: Partial<WordOptions>): string | undefined`, saves `wordKey(word)`
  - `edit(word: string, changes: Partial<WordOptions & { word: string }>): boolean`, replaces `rename`
  - `said(text: string): string[]`, replaces `bannedWords`
  - `wordList(): TrackedWord[]`, most said first
- `WordsInfo["words"]` becomes `TrackedWord[]`

- [ ] **Step 1: Write the failing migration test in `Store.test.ts`**

In a temporary folder, open a `SqliteStore`, add guild `g1`, and take the file back to version 4 (`ALTER TABLE banned_word DROP COLUMN` for both columns, `PRAGMA user_version = 4`). Insert the word `bad` and a count of 3 for `u1`, close it and open a new `SqliteStore`:

```ts
assert.deepEqual(new WordList(store, "g1").wordList(), [
  { word: "bad", count: 3, anywhere: false, disguised: false },
]);
assert.equal(store.db.prepare("PRAGMA user_version").get()!.user_version, 5);
```

- [ ] **Step 2: Write the failing `WordList` tests**

Delete the `buildBannedRegex` tests, now in Task 1. Add the two `false` options to the existing `wordList()` expectation, use `said("bad")` in "keeps the guilds apart", and turn the `rename(a, b)` calls into `edit(a, { word: b })`. Add:

```ts
it("saves the options, and edits them without losing counts or bindings", () => {
  const words = new WordList(store, "g1");
  const sentences = new SentenceList(store, "g1");
  words.add("vãi", { anywhere: true });
  words.count("vãi", "u1");
  sentences.add("Hey");
  sentences.bind(["vãi"], [sentences.all()[0].id]);
  assert.deepEqual(words.said("vãilồn"), ["vãi"]);

  assert.equal(words.edit("vãi", { word: "vãi", disguised: true }), true);
  assert.equal(words.edit("vãi", { word: "vcl" }), true);
  assert.deepEqual(words.wordList(), [{ word: "vcl", count: 1, anywhere: true, disguised: true }]);
  assert.deepEqual(sentences.all()[0].words, ["vcl"]);

  assert.equal(words.edit("vcl", { word: "vl", anywhere: false }), true);
  assert.deepEqual(words.wordList(), [{ word: "vl", count: 1, anywhere: false, disguised: true }]);
  assert.equal(words.edit("gone", { anywhere: true }), false);
});
it("handles a word saved in another Unicode form", () => {
  const old = "vãi".normalize("NFD");
  store.db.prepare("INSERT INTO banned_word (guild_id, word) VALUES ('g1', ?)").run(old);
  const words = new WordList(store, "g1");
  assert.equal(words.add("vãi"), undefined);
  for (const word of words.said("vãi")) words.count(word, "u1");
  assert.equal(words.wordList()[0].count, 1);
  assert.equal(words.edit("vãi", { anywhere: true }), true);
  assert.equal(words.remove("VÃI"), "VÃI");
  assert.deepEqual(words.wordList(), []);
});
```

- [ ] **Step 3: Run `npm run compile`.** Expected: FAIL on the missing members.

- [ ] **Step 4: Implement**

- `Store.ts`: step 5 adds `anywhere` and `disguised`, both `INTEGER NOT NULL DEFAULT 0`, to `banned_word`, in a transaction like step 4.
- `Lists.ts`: the interfaces above; delete `buildBannedRegex`, `bannedWords` and `rename`. `add` and `remove` keep returning the word as typed. `edit` returns false when the word is not tracked, the new word is empty, or another word has its key. The same key means no rename. Rename and options are saved in one transaction; an option not given is kept. The word ranking of a user stays `Ranking[]`.
- `messageCreate.ts`: `const said = guildData.words.said(message.content)`, then count and pick the reply from these words.
- `word/edit.ts`: call `list.edit(word, { word: next })`.

- [ ] **Step 5: Run `npm test`.** Expected: PASS.

- [ ] **Step 6: Commit**: `save how each banned word is matched`

---

### Task 3: Set the options from Discord and the console

**Files:**
- Modify: `src/commands/word-ranking/word/add.ts`, `edit.ts`, `list.ts`, `src/commands/word-ranking/_group.ts`, `README.md:47`
- Test: create `src/commands/word-ranking/_word.test.ts` (files starting with `_` are not loaded as commands)

**Interfaces:**
- Consumes: `WordList.add`, `edit`, `find`, `wordList`
- Produces: `word add <word> [anywhere] [disguised]` and `word edit <word> [new] [anywhere] [disguised]`, in this order, which Task 4 relies on
- Produces, in `_group.ts`: `matchOptions: OptionSpec[]`, the two boolean options shared by both commands

- [ ] **Step 1: Write the failing tests**

Point `Database.use` at a temporary folder and `Database.add("g1")`; restore with `Database.use(path.join(".", "database"))` and delete the folder after. Read typed lines with `readOptions(command.options, tokenize(line))` and pass the values to `command.run` with `guildId: "g1"`. Assert, in order:

| Command | Line | Reply |
|---|---|---|
| add | `vãi true` | `Added the word vãi to the tracking list.` |
| add | `"đồ ngu"` | `Added the word đồ ngu to the tracking list.` |
| edit | `vãi` | `Give a new word, anywhere or disguised.` |
| edit | `vãi vãi false true` | `Changed the word vãi.` |
| edit | `vãi vcl` | `Changed the word vãi to vcl.` |
| edit | `gone new` | `The word is not tracked, or the new one already is.` |

Also assert:

- `readOptions(add.options, tokenize("đồ ngu"))` is `The option <anywhere> must be true or false`.
- After `edit` with only `{ word: "vcl", anywhere: true }`, as Discord sends it, the field values of `list` are, in any order, `vcl (anywhere, disguised)` and `đồ ngu`.
- `readBinding` finds `vcl` when given `VCL`, and `đồ ngu` when given it in NFD, returning the saved spellings.

- [ ] **Step 2: Compile and run `dist/commands/word-ranking/_word.test.js`.** Expected: FAIL.

- [ ] **Step 3: Implement**

- Option descriptions, exact: `Also match inside other words, like bad in badge` and `Also match stretched or split, like baaad or b.a.d; with anywhere, only for long words`.
- `edit`: `new` is optional. Say `to <new>` only when the new word differs from the old one.
- `list`: add `(anywhere)`, `(disguised)` or `(anywhere, disguised)` after the word; `rankingReply` does not change.
- `readBinding`: resolve each word with `WordList.find`, and keep the same error for unknown ones.
- `README.md`: after the list of the `/word-ranking` subcommands, explain both options, their false matches (`god` finds `good`; `an` with both finds `la nam`), and that a phrase in the console needs quotes.

- [ ] **Step 4: Run `npm test`.** Expected: PASS.

- [ ] **Step 5: Commit**: `choose how a banned word is matched when adding or changing it`

---

### Task 4: Set the options from the web panel

**Files:**
- Modify: `web/src/WordList.tsx`, `web/src/WordEditor.tsx`
- Create: `web/src/WordRow.tsx`

**Interfaces:**
- Consumes: `TrackedWord`, and the option order of Task 3
- Produces: `WordRow({ item, busy, ticked, onTick, send })` with `item: TrackedWord`, `ticked: boolean`, `onTick: () => void`

- [ ] **Step 1: Move the row of `WordList` to `WordRow`**, with its rename and delete. Type `words` as `TrackedWord[]` and drop the `!` after `item.word`.

- [ ] **Step 2: Add the checkboxes**

Labels are `Match anywhere` and `Match disguised`, disabled while `busy`.

- In a row they show the saved value. A change sends `COMMANDS.word.edit` with `item.word, item.word, String(anywhere), String(disguised)`.
- In the add form they start unticked and are sent as `word, String(anywhere), String(disguised)`. They reset with the text after sending.

- [ ] **Step 3: Run `npm test`.** Expected: PASS, including `tsc -p web`.

- [ ] **Step 4: Try it on a copy of the database**

Copy the `database` folder to a scratch folder, open it once through `Database.use` and check that its words and counts are unchanged and `user_version` is 5. Never open the original. Then open the panel on that copy without logging the bot in to Discord, and check: add with each option, toggle in a row, rename keeps the options, a duplicate shows the error of the bot, the empty list, and no horizontal scrolling at 375 px.

- [ ] **Step 5: Commit**: `choose how a banned word is matched on the web panel`
