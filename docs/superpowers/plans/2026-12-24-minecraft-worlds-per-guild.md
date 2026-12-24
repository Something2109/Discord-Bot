# Minecraft worlds per guild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to
> implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each guild gets its own Minecraft server folder (its own whitelist, ops, bans, `server.properties`), and each
world carries its version, name and description in a `bot-world.json` of its folder.

**Architecture:** The disk becomes the source of truth for the worlds: `MC_WORLD_DIR/<guildId>/<folder>` says who owns a
world, `<folder>/bot-world.json` says its version, name and description. A world is named `<guildId>/<folder>` inside the
bot. The server runs with the guild folder as its working folder and the jar of the version of the world. A one-time
mover puts the old worlds in place, reading the old database tables, which stay.

**Tech Stack:** TypeScript strict, Node `node:sqlite`, discord.js 14, express 5, React 19, mocha with `node:assert/strict`.

**Spec:** `docs/superpowers/specs/2026-12-24-minecraft-worlds-per-guild-design.md`

## Global Constraints

- Root `CLAUDE.md` and `web/CLAUDE.md`: 2 spaces, double quotes, semicolons, at most 120 columns, at most 500 lines per
  file, comments only say why, `Logger` not `console.log`, `type` over `interface` except for what a class implements.
- SQL stays in `src/utils/database/`. A table change is a new migration step (14), never an edit of an old one.
- A command group does not import from another group; shared code goes to `src/utils/`.
- Data read from `bot-world.json` is outside data: check it where it is read.
- The world file is named exactly `bot-world.json`, with the fields `version`, `name`, `description`, all optional strings.
- A guild folder is named by the guild id. The id of a world is `<guildId>/<folder>`, or `<folder>` alone for a world
  not in a guild.
- Nothing of the old data is deleted: old tables, `MC_DIR/current-version` and the old shared files in `MC_DIR` stay.
- Help pages are in Vietnamese and English, like the other `_helpTexts.ts`.
- Every task leaves `npm test` passing: update the callers it breaks in the same task, in the smallest way; later
  tasks finish them.
- Run tests: `npm test` (compiles, then mocha on `dist/**/*.test.js`). One file:
  `npm run compile && npx mocha dist/<path>.test.js`.

## Review Focus

- A `version` in `bot-world.json` like `../../x` reaches `path.join(store, version)`: refuse anything not matching
  `^\w[\w.-]{0,63}$` as "not set" with an error (test in Task 1).
- An old world whose folder name is only digits (looks like a guild id) at the root: a root folder holding `level.dat`
  is a world, never a guild folder (test in Task 2).
- A direct message (`guildScope` gives `""`) must see no world, not the worlds "not in a guild" (test in Task 2).
- First start of a world without a version while Mojang is down and nothing is downloaded: the start fails with a
  clear reason, the file is not written (test in Task 5).
- The mover run twice, or after a crash halfway: worlds already in a guild folder are not touched, files already
  written are not overwritten (test in Task 4).

---

### Task 1: World id and world file

**Files:**
- Create: `src/utils/mc-server/world/worldId.ts`, `src/utils/mc-server/world/WorldFile.ts`
- Test: `src/utils/mc-server/world/worldId.test.ts`, `src/utils/mc-server/world/WorldFile.test.ts`

**Interfaces:**
- Produces:
  - `type WorldRef = { guildId: string; folder: string }` (`guildId` is `""` for a world not in a guild)
  - `worldId(guildId: string, folder: string): string`, `parseWorldId(id: string): WorldRef`
  - `GUILD_FOLDER = /^\d{17,20}$/`, `isGuildId(value: string): boolean`
  - `WORLD_FILE = "bot-world.json"`, `type WorldMeta = { version?: string; name?: string; description?: string }`
  - `readWorldFile(worldDir: string): { meta: WorldMeta; error?: string }`
  - `writeWorldFile(worldDir: string, change: WorldMeta): void` (merges into what is there)

- [ ] **Step 1: Write the failing tests**

```ts
it("joins and splits the id of a world", () => {
  assert.equal(worldId("123456789012345678", "survival"), "123456789012345678/survival");
  assert.equal(worldId("", "old"), "old");
  assert.deepEqual(parseWorldId("123456789012345678/survival"), { guildId: "123456789012345678", folder: "survival" });
  assert.deepEqual(parseWorldId("old"), { guildId: "", folder: "old" });
});
it("reads nothing from a folder without the file", () => {
  assert.deepEqual(readWorldFile(dir), { meta: {} });
});
it("keeps the other fields when writing one", () => {
  writeWorldFile(dir, { name: "Survival", version: "1.21.4" });
  writeWorldFile(dir, { description: "Main" });
  assert.deepEqual(readWorldFile(dir).meta, { name: "Survival", version: "1.21.4", description: "Main" });
});
it("drops fields of the wrong type or a version that is not a version", () => {
  fs.writeFileSync(path.join(dir, WORLD_FILE), JSON.stringify({ version: "../../x", name: 3, description: "ok" }));
  const { meta, error } = readWorldFile(dir);
  assert.deepEqual(meta, { description: "ok" });
  assert.match(String(error), /version/);
});
it("tells a broken file instead of throwing", () => {
  fs.writeFileSync(path.join(dir, WORLD_FILE), "{");
  const { meta, error } = readWorldFile(dir);
  assert.deepEqual(meta, {});
  assert.match(String(error), /bot-world\.json/);
});
```

- [ ] **Step 2: Run them to see them fail** — `npm run compile` fails on the missing modules.
- [ ] **Step 3: Implement both modules.** A version is valid if it matches `^\w[\w.-]{0,63}$`. `name` at most 100
  characters, `description` at most 1000; longer or not a string is dropped with an error. Write with 2-space JSON and a
  final new line.
- [ ] **Step 4: Run the tests to see them pass**
- [ ] **Step 5: Commit** — `add the id of a world and its bot-world.json file`

### Task 2: WorldService on the folders of the guilds

**Files:**
- Modify: `src/utils/mc-server/world/WorldService.ts`, `src/utils/web/types.ts` (`WorldInfo`)
- Delete: `src/utils/mc-server/world/WorldRepository.ts`
- Test: rewrite `src/utils/mc-server/world/WorldService.test.ts` (no database any more)

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `WorldInfo` becomes `{ id; guild: string; folder; name; description; version?: string; status; modified?; running;
    backups }` (`guilds` is gone). `World` keeps its derivation from it.
  - `new WorldService(root, runningWorld, orphan, saveWorld?, prepareGuild?: (guildId: string) => void)`
  - Same methods as today, taking a world id where they took a folder: `list(guildId?)`, `get(id)`,
    `find(query, guildId?)`, `choose(last, guildId?)`, `canUse(guildId, id)`, `suggest(typed, guildId?)` (value: the id),
    `rename(id, name)`, `describe(id, text)`, `trash(id)`, `backups(id)`, `isBusy(id)`, `settled()`,
    `backup(id, keep, auto?)`, `backupStopped(id, keep)`, `restore(id, backupId)`, `size(id)`.
  - New: `setVersion(id: string, version: string): void`, `create(guildId: string, folder: string, name?: string)`,
    `move(id: string, guildId: string): World | string`, `fileError(id: string): string | undefined`.
  - `allow` and `deny` are gone.

- [ ] **Step 1: Write the failing tests** (temp folder, guild ids `G1 = "111111111111111111"`, `G2 = "222222222222222222"`)

```ts
it("finds the worlds in the guild folders and the old ones at the root", () => {
  makeWorld(`${G1}/survival`); makeWorld(`${G2}/survival`); makeWorld("old");
  assert.deepEqual(worlds.list().map((w) => [w.id, w.guild]).sort(),
    [[`${G1}/survival`, G1], [`${G2}/survival`, G2], ["old", ""]]);
});
it("takes a root folder with level.dat as a world even if its name is digits", () => {
  makeWorld("333333333333333333");
  assert.equal(worlds.get("333333333333333333")?.guild, "");
});
it("shows a guild only its worlds and a direct message none", () => {
  makeWorld(`${G1}/a`); makeWorld(`${G2}/b`); makeWorld("old");
  assert.deepEqual(worlds.list(G1).map((w) => w.folder), ["a"]);
  assert.deepEqual(worlds.list(""), []);
  assert.equal(worlds.canUse("", "old"), false);
  assert.equal(worlds.canUse(G1, `${G1}/a`), true);
  assert.equal(worlds.canUse(G2, `${G1}/a`), false);
});
it("reads the name, description and version from the world file", () => { /* writeWorldFile then get(id) */ });
it("creates a world in the folder of its guild, preparing the guild folder", () => {
  // prepareGuild spy called once with G1; bot-world.json has { name: "Main" }; status "new"
});
it("moves a world and its backups to another guild", async () => {
  // backup first; move(`${G1}/a`, G2) -> id `${G2}/a`, backups(`${G2}/a`).length === 1
});
it("refuses to move a running world, or onto a folder the guild already has", () => {
  assert.match(String(worlds.move(`${G1}/a`, G2)), /Stop the server/);   // running = `${G1}/a`
  assert.match(String(worlds.move(`${G1}/b`, G2)), /already has/);       // G2/b exists
});
it("never chooses a world not in a guild", () => { /* only "old" exists: choose("old") is a string */ });
```

  Keep the existing backup, restore, trash and busy tests, with ids instead of folders.
- [ ] **Step 2: Run them to see them fail**
- [ ] **Step 3: Implement.** `scan()` walks the root: a folder with `level.dat` (or empty) is a world not in a guild; a
  folder matching `GUILD_FOLDER` without `level.dat` is a guild folder, whose sub-folders are scanned the same way.
  Folders starting with `.` are skipped at both levels. Backups, trash and `.restoring-*` live in the parent of the world
  (the guild folder, or the root for a world not in a guild): build `new WorldBackups(parent)` per call. There is no
  "missing" world any more without a record: drop that status from `list`, keep it in the type for the web panel.
  `create` validates the guild id and the folder (today's regex). `move` refuses an orphan server, a running or busy
  world, the same guild, and an existing target folder.
- [ ] **Step 4: Update the callers** (`world/*` commands, `mc-server start`, `ServerPanel`, `checkGuild`, `instance.ts`,
  `web/index.ts`, `WorldRow.tsx`) to pass ids, and delete `src/commands/world/allow.ts` and `deny.ts` (their saved
  permission rules are removed and logged by `removeExcept` in `app.ts`). Run `npm test` and expect PASS.
- [ ] **Step 5: Commit** — `find the worlds in the folders of the guilds, with their file`

### Task 3: Guild folder and the last worlds

**Files:**
- Create: `src/utils/mc-server/world/guildFolder.ts`, `src/utils/database/LastWorlds.ts`
- Modify: `src/utils/database/Store.ts` (migration 14), `src/utils/database/Database.ts`
- Rename: `src/utils/database/SqliteWorldRepository.ts` to `src/utils/database/LegacyWorlds.ts` (read only)
- Test: `src/utils/mc-server/world/guildFolder.test.ts`, `src/utils/database/LastWorlds.test.ts`,
  update `SqliteWorldRepository.test.ts` into `LegacyWorlds.test.ts`

**Interfaces:**
- Produces:
  - `prepareGuildFolder(root: string, guildId: string, from: { serverDir: string; customJar: boolean; copyLists: boolean })`
    — makes the folder; copies each of these only when missing in the target and present in `serverDir`:
    `server.properties`; with `copyLists`: `whitelist.json`, `ops.json`, `banned-players.json`, `banned-ips.json`,
    `usercache.json`; with `customJar`: `plugins/`, `mods/`, `config/`.
  - Migration 14: `CREATE TABLE last_world (guild_id TEXT PRIMARY KEY, world TEXT NOT NULL)`, no reference to `guild`.
    `''` is the whole bot.
  - `class SqliteLastWorlds { get(guildId: string): string | undefined; set(guildId: string, world: string): void }`
  - `type LegacyWorld = { folder: string; name: string; description: string; guilds: string[] }`,
    `class LegacyWorlds { all(): LegacyWorld[] }`
  - `Database.lastWorlds`, `Database.legacyWorlds` (replace `Database.worlds`)

- [ ] **Step 1: Write the failing tests**

```ts
it("copies the server files once, and the lists only when asked", () => {
  prepareGuildFolder(root, G1, { serverDir, customJar: false, copyLists: false });
  assert.ok(fs.existsSync(path.join(root, G1, "server.properties")));
  assert.ok(!fs.existsSync(path.join(root, G1, "whitelist.json")));
  fs.writeFileSync(path.join(root, G1, "server.properties"), "motd=mine\n");
  prepareGuildFolder(root, G1, { serverDir, customJar: true, copyLists: true });
  assert.equal(fs.readFileSync(path.join(root, G1, "server.properties"), "utf8"), "motd=mine\n");
  assert.ok(fs.existsSync(path.join(root, G1, "whitelist.json")));
  assert.ok(fs.existsSync(path.join(root, G1, "plugins", "a.jar")));
});
it("remembers the last world of the bot and of each guild", () => {
  lastWorlds.set("", `${G1}/a`); lastWorlds.set(G1, `${G1}/a`);
  assert.equal(lastWorlds.get(""), `${G1}/a`);
  assert.equal(lastWorlds.get(G2), undefined);
});
it("keeps the last world of a guild the bot left", () => { /* store.removeGuild(G1); get(G1) still set */ });
```

  Migration test in the style of `Store.test.ts`: a file at `user_version = 13` opens at 14 with `last_world`.
- [ ] **Step 2: Run them to see them fail**
- [ ] **Step 3: Implement.** `fs.cpSync(..., { recursive: true })` for the folders.
- [ ] **Step 4: Run the tests to see them pass**
- [ ] **Step 5: Commit** — `make the folder of a guild and remember the last worlds`

### Task 4: Move the old worlds into the guild folders

**Files:**
- Create: `src/utils/mc-server/world/moveOldWorlds.ts`
- Test: `src/utils/mc-server/world/moveOldWorlds.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 3.
- Produces:
  `moveOldWorlds(root: string, old: { worlds: LegacyWorld[]; version?: string; lastFolder?: string; serverDir: string;
  customJar: boolean }, logger: Pick<Logger, "log" | "warn" | "error">): { lastWorld?: string }`

- [ ] **Step 1: Write the failing tests**

```ts
it("moves a world of one guild with its backups, lists and file", () => {
  // root/survival/level.dat, root/.backups/survival/<id>/level.dat, serverDir/whitelist.json
  const { lastWorld } = moveOldWorlds(root, { worlds: [{ folder: "survival", name: "S", description: "d",
    guilds: [G1] }], version: "1.21.4", lastFolder: "survival", serverDir, customJar: false }, logger);
  assert.ok(fs.existsSync(path.join(root, G1, "survival", "level.dat")));
  assert.ok(fs.existsSync(path.join(root, G1, ".backups", "survival")));
  assert.ok(fs.existsSync(path.join(root, G1, "whitelist.json")));
  assert.deepEqual(readWorldFile(path.join(root, G1, "survival")).meta,
    { name: "S", description: "d", version: "1.21.4" });
  assert.equal(lastWorld, `${G1}/survival`);
});
it("leaves a world of no guild or several guilds in place, with its file and a warning", () => {
  // guilds: [] and [G1, G2]: still at root/<folder>, bot-world.json written, logger.warn called naming each
});
it("writes no version with a custom jar", () => { /* customJar: true -> meta has no version */ });
it("does nothing more the second time", () => {
  // run twice; second run: no rename, file content unchanged (edit the file between the runs to check)
});
it("stops at a failed move and leaves the rest where it was", () => {
  // target root/G1/survival already exists as a file -> logger.error called, root/other still at the root
});
```

- [ ] **Step 2: Run them to see them fail**
- [ ] **Step 3: Implement.** For each legacy world, then each root folder holding `level.dat` that no record names:
  write the file only if it is missing (`name`, `description`, and `version` unless `customJar`); with exactly one
  guild, `prepareGuildFolder(..., copyLists: true)`, rename the world, then rename `root/.backups/<folder>` to
  `root/<guildId>/.backups/<folder>` if it exists. On an error: `logger.error` and return what was done so far.
  `lastWorld` is the new id of `lastFolder`, or `lastFolder` itself if it did not move.
- [ ] **Step 4: Run the tests to see them pass**
- [ ] **Step 5: Commit** — `move the old worlds into the folders of their guild`

### Task 5: Version store without a current version

**Files:**
- Modify: `src/utils/mc-server/ServerJar.ts`
- Test: update `src/utils/mc-server/ServerJar.test.ts`

**Interfaces:**
- Produces (replacing `installed`, `install`, `update`, `select`, `file`, the current check of `remove`):
  - `info(id: string): InstalledJar | undefined`, `fileOf(id: string): string`
  - `ensure(id: string): Promise<{ version: string; from: "store" | "download" }>` — checks the stored jar, downloads
    when missing or damaged; throws for a custom jar or while another download runs.
  - `newestRelease(): Promise<string>` — Mojang's latest release; if Mojang fails, the stored version with the newest
    `releaseTime`; if none, throws `Error("cannot reach Mojang and no version is downloaded yet")`.
  - `legacyVersion(): string | undefined` — reads `current-version`, for the mover only.
  - `remove(id)` refuses only a version not stored or being downloaded.
  - `isCustom` is `!!customJar`. A `server.jar` in `MC_DIR` that `migrate()` cannot move is no longer run: log a warning
    saying to set `MC_DIR` to it.

- [ ] **Step 1: Update the tests.** New cases: `newestRelease` with a failing fetch and two stored versions returns the
  newer by `releaseTime`; with nothing stored it rejects with `/no version is downloaded/`; `ensure` of a stored valid
  jar returns `from: "store"` without fetching; `remove` of a version still recorded nowhere works. Delete the tests of
  `current-version`, `install` and `installed`.
- [ ] **Step 2: Run them to see them fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the tests to see them pass**
- [ ] **Step 5: Commit** — `keep the versions in the store, each world picks its own`

### Task 6: Run the server in the guild folder with the version of the world

**Files:**
- Modify: `src/utils/mc-server/ServerConfig.ts`, `src/utils/mc-server/Server.ts`, `src/utils/mc-server/instance.ts`
- Test: update `src/utils/mc-server/ServerConfig.test.ts`, `src/utils/mc-server/Server.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 3, 4, 5.
- Produces:
  - `ServerConfig`: `serverDir(guildId: string): string` (= `path.join(WorldPath, guildId)`),
    `arguments(world: WorldRef, jar: string): string[]` — memory flags, the two `-D...encoding=UTF-8`,
    `-DbundlerRepoDir=<Directory>`, `-jar <jar>`, `--nogui` unless `mc.gui`, `--universe <serverDir>`,
    `--world <folder>`; `prepare(guildId)` makes the folder and its `eula.txt`;
    `readProperty(key, guildId)`, `writeProperty(key, value, guildId)`. `world`, `level-name` and `prepare()` without a
    guild are gone.
  - `Server`: `world: string` (an id, set before `start()`), `directoryOf(guildId): string`,
    `property(key, guildId?)` (default: the guild of `world`), and three hooks set by `instance.ts`:
    `worldVersion?: { get(id: string): string | undefined; set(id: string, version: string): void }`,
    `remember?: (id: string) => void` (called once the process is spawned).
  - `start()` refuses a world not in a guild ("move it to a server first with world move"). Then, without a custom jar:
    version = `worldVersion.get(world)` or `await jar.newestRelease()`; `await jar.ensure(version)`; only after that,
    `worldVersion.set` if the file had none. The Java check uses `jar.info(version)?.java`. Spawn with
    `cwd: serverDir(guildId)`.
  - `instance.ts`: before the `WorldService`, if `!server.leftRunning()`, run `moveOldWorlds` with
    `Database.legacyWorlds.all()`, `server.jar.legacyVersion()`, the old `level-name` of `MC_DIR/server.properties`;
    then `server.world = Database.lastWorlds.get("") ?? lastWorld ?? ""`. `remember` sets `lastWorlds` for `""` and for
    the guild. `worldVersion` goes through `worlds.get(id)?.version` and `worlds.setVersion`. `prepareGuild` calls
    `prepareGuildFolder(root, id, { serverDir: Directory, customJar: jar.isCustom, copyLists: false })`.

- [ ] **Step 1: Update the tests**

```ts
it("starts in the folder of the guild with the jar of the version of the world", async () => {
  // fake spawner records (command, args, cwd); server.world = `${G1}/survival`; worldVersion.get -> "1.21.4"
  assert.equal(spawned.cwd, path.join(worldDir, G1));
  assert.deepEqual(spawned.args.slice(-4), ["--universe", path.join(worldDir, G1), "--world", "survival"]);
  assert.ok(spawned.args.includes(`-DbundlerRepoDir=${mcDir}`));
});
it("writes the newest release in a world without a version, once downloaded", async () => { /* set called once */ });
it("does not write a version when none can be found", async () => {
  // newestRelease rejects -> start returns Offline, notify text matches /no version is downloaded/, set not called
});
it("refuses a world not in a guild", async () => { /* server.world = "old" -> Offline, /world move/ */ });
it("writes eula.txt in the guild folder", async () => { /* exists in worldDir/G1 */ });
```

- [ ] **Step 2: Run them to see them fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the tests to see them pass**
- [ ] **Step 5: Try `-DbundlerRepoDir` on a real jar:** with a downloaded 1.21.x jar, start it once from a temp guild
  folder and check `libraries/` appears in `MC_DIR`, not in the guild folder. If not, remove the flag and note it in the
  spec under Server settings (one copy per guild is accepted).
- [ ] **Step 6: Commit** — `run the server in the folder of the guild, with the version of the world`

### Task 7: Whitelist per guild

**Files:**
- Modify: `src/utils/mc-server/Whitelist.ts`, `src/utils/mc-server/checkGuild.ts`,
  `src/commands/mc-whitelist/{list,add,remove,on}.ts`, `src/commands/mc-server/cmd.ts`
- Test: update `src/utils/mc-server/Whitelist.test.ts`, `src/commands/mc-whitelist/_access.test.ts`

**Interfaces:**
- Consumes: Task 6 (`server.directoryOf`, `server.property(key, guildId)`, `server.world`).
- Produces:
  - `Whitelist.info(guildId: string): WhitelistInfo` (the `enabled` fallback is kept per guild); `add`, `remove`,
    `turn` unchanged, reading back the guild of `server.world`.
  - `checkWhitelistGuild(context: Context): Promise<Result | void>` in `checkGuild.ts`: on the console, nothing; on
    Discord, and on the web panel with a guild chosen, refuse unless the server runs a world of that guild
    ("The server runs a world of another server" / "Server is not running").
  - `mc-whitelist list`: Discord and web use `context.guildId` (web without one: "Choose a server first"); the console
    uses the guild of `server.world`.

- [ ] **Step 1: Update the tests:** two guild folders with different `whitelist.json`, `info(G1)` and `info(G2)` differ;
  web with guild `G2` while `G1/a` runs is refused by `checkWhitelistGuild`; console is not.
- [ ] **Step 2: Run them to see them fail**
- [ ] **Step 3: Implement.** `add`, `remove`, `on` and the `whitelist` part of `cmd` use `checkWhitelistGuild` instead
  of `checkGuild`.
- [ ] **Step 4: Run the tests to see them pass**
- [ ] **Step 5: Commit** — `keep one whitelist per guild`

### Task 8: World and version commands

**Files:**
- Modify: `src/commands/world/{_group,new,list,info,rename,describe,backup,backups,restore,delete,_helpTexts}.ts`,
  `src/commands/mc-server/start.ts`, `src/commands/mc-version/{_group,install,update,current,list,cached,remove,
  _helpTexts}.ts`, `src/utils/mc-server/ServerPanel.ts`, `src/utils/mc-server/ChatBridge.ts` (only if types need it)
- Create: `src/commands/world/move.ts`, `src/utils/mc-server/world/targetWorld.ts`
- Test: `src/utils/mc-server/world/targetWorld.test.ts`

**Interfaces:**
- Consumes: Tasks 2, 3, 5, 6.
- Produces:
  - `targetWorld(worlds: WorldService, lastWorlds: Pick<SqliteLastWorlds, "get">, context: WorldScope,
    named?: string): World | string` — the named world (in the scope of `guildScope`), else the last world of the guild
    (console: of the bot), else the only world of the scope, else "Name the world".
  - `world new <guild> <folder> [name]` (console): `guild` autocompletes the guild names, value the id.
  - `world move <world> <guild>` (console, web).
  - `world list` / `info` show the guild name (console, web) and the version ("set at its first start" without one),
    and `fileError` if any.
  - `mc-version install <version> [world]`, `update [world]`, `current [world]`: `world` autocompletes with
    `worlds.suggest(typed, guildScope(query))`. Refused while that world runs, while a download runs, or with a custom
    jar. Older than the world's version: console only (today's text). On success `worlds.setVersion`.
    `checkGuild` is removed from them.
  - `mc-version list` / `cached`: "downloaded" instead of "installed".
  - `mc-server start`: a world not in a guild is refused with the `world move` hint.

- [ ] **Step 1: Write the failing test** for `targetWorld`: named world found; no name and a last world of the guild;
  no last world and one world; two worlds and no last: `/Name the world/`; a guild never gets a world of another guild.
- [ ] **Step 2: Run it to see it fail**
- [ ] **Step 3: Implement `targetWorld` and the commands; update both help pages in Vietnamese and English** (remove
  `allow`/`deny`, add `move`, the `world` option of `mc-version`, and that each guild has its own whitelist).
- [ ] **Step 4: Run `npm test` to see everything pass**
- [ ] **Step 5: Commit** — `move the worlds between guilds and pick the version of each world`

### Task 9: Web panel

**Files:**
- Modify: `src/utils/web/types.ts` (`ServerInfo.version` removed, `PanelState.whitelist?: WhitelistInfo`),
  `src/utils/web/index.ts`, `web/src/commands.ts`, `web/src/WorldRow.tsx`, `web/src/Worlds.tsx`,
  `web/src/ServerVersion.tsx`, `web/src/Whitelist.tsx`, `web/src/App.tsx` if it passes these props

**Interfaces:**
- Consumes: Tasks 2, 7, 8.
- Produces:
  - `state(guildId)`: `whitelist: guildId ? whitelist.info(guildId) : undefined`; worlds with `id`, `guild`, `version`.
  - World row: shows the guild name and the version; the allow/remove button becomes a guild `select` plus a "Move"
    button sending `world move <id> <guildId>` (confirm, `danger` style not needed: it is not destructive).
  - Version section: a world `select` (default: the running world, else the first), install/update send the `world`
    option.
  - Whitelist section: without a chosen guild, "Choose a server to see its whitelist".

- [ ] **Step 1: Implement**, following `web/CLAUDE.md` (loading, empty, error, pending states; no fetch in components).
- [ ] **Step 2: Run `npm test`** (it builds the panel too) and expect PASS.
- [ ] **Step 3: Check it in the browser:** start the bot with `WEB_PORT` set on a copy of the data, open the panel,
  move a world, change a world's version, switch guilds and see each whitelist.
- [ ] **Step 4: Commit** — `show the guild and version of each world on the web panel`

### Task 10: Try it on a copy of the real data

- [ ] **Step 1:** Copy `database/`, the world folder and `MC_DIR` of the main checkout to a temp folder; point
  `MC_DIR`, `MC_WORLD_DIR` and the database there.
- [ ] **Step 2:** Start the bot once: the log shows each moved world and each warning; the folders match the spec's
  layout; `current-version` and the old tables are still there.
- [ ] **Step 3:** Start it a second time: nothing is moved again.
- [ ] **Step 4:** Start a world from the console, check `bot-world.json` got its version and the process runs in the
  guild folder.
- [ ] **Step 5:** `npm test` passes. Report what could not be checked (for example a Paper or Fabric jar).
