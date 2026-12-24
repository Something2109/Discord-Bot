# Minecraft worlds per guild

Draft of 2026-12-24, waiting for approval.

## Why

The bot runs one Minecraft server folder (`MC_DIR`) for every world. Minecraft reads `whitelist.json`, `ops.json`,
the ban lists and `server.properties` from the folder it runs in, never from the world, so every world shares them.
A Manage Server admin of any guild can start a world of that guild, add a name with `mc-whitelist add`, and that
player can then join the worlds of every other guild. The version is shared the same way: `mc-version install` from one
guild changes it for all, and a world opened by a newer version cannot go back.

The bot already ties each world to guilds (`world_access`), but the files on the disk do not follow it.

## What

Each guild gets its own server folder, holding its worlds and the files Minecraft keeps beside them. The server runs
in the folder of the guild of the world it starts. Each world carries a file with what it needs to run, so a world
folder can be moved, copied or restored without breaking.

```
MC_WORLD_DIR/
  <guildId>/                  the folder the server runs in, for every world of this guild
    whitelist.json            one list for all the worlds of the guild
    ops.json, banned-players.json, banned-ips.json, usercache.json
    server.properties, eula.txt, logs/
    survival/                 a world: level.dat, region/...
      bot-world.json          its version, name and description
    creative/
    .backups/<folder>/<id>/   the backups of its worlds
    .trash/
  survival/                   an old world not moved into a guild yet (see Moving the old data)
MC_DIR/                       only the jars: versions/<version>/server.jar, the libraries
```

- The folder is named by the guild id, which never changes, not by its name.
- The server starts with `cwd = MC_WORLD_DIR/<guildId>`, `--universe .` (or the absolute folder) and
  `--world <folder>`, with the jar of the version of the world.
- Minecraft keeps the whitelist, operators and bans of each guild apart by itself. It stays their only source of
  truth: the bot reads `whitelist.json` of a guild folder and changes it only through the console commands, as today.
- Ops and bans are per guild too. It comes with the folder Minecraft runs in, not something to choose.
- **The disk is the source of truth for the worlds**: which guild owns a world is the folder it is in, and its version,
  name and description are in its `bot-world.json`. The database keeps nothing about the worlds any more.

## The world file

`<world>/bot-world.json`:

```json
{ "version": "1.21.4", "name": "Survival", "description": "The main world" }
```

- Minecraft ignores it. A backup copies it with the world, so restoring an old backup also brings back the version
  that world was saved with, and `world move` or a copy by hand carries everything.
- It is read like any outside data: a field missing or of the wrong type is taken as not set, and a broken file is
  told on the console and in the reply, never a crash. A version not in the store or the Mojang list refuses the start
  with the reason.
- **Version**: the jar of `MC_DIR/versions/<version>/` is used, downloaded first if missing. Without a version, the
  newest release of Mojang is used, or the newest release already downloaded if Mojang cannot be reached, and the bot
  **writes it in the file at that first start**. From then the world stays on that version until `mc-version update`
  or `install` changes it, since a world opened by a newer version cannot go back.
- **Name and description**: the folder name and an empty text when not set. `world rename` and `world describe` write
  the file.
- With a custom jar (`MC_DIR` pointing to a `.jar`), the version of the file is ignored and never written: the bot
  cannot know what the jar is.

## Rules

- **A world belongs to exactly one guild**, the one of the folder it is in. Sharing a world between guilds is gone.
  Giving another guild the same world means copying it into that guild's folder from the console.
- `world new <guild> <folder> [name]`, console only, takes the guild when the world is made. The guild is given by id
  or name, with suggestions. The file is written with the name; the version is set at the first start.
- `world allow` and `world deny` are replaced by `world move <world> <guild>`, console and web panel only. It moves the
  folder and its backups to the folder of the other guild. It is refused while the world runs or is being copied, or
  if the other guild already has a world with the same folder name.
- On Discord a guild only ever sees and acts on the worlds in its own folder, as today with `guildScope`. A command
  without a guild (a direct message) sees no world.
- **The version commands act on one world.** `mc-version install`, `update` and `current` get a `world` option, by
  default the world last started by the guild (on the console: the last started world). They are refused while that
  world runs. Going back to an older version stays console only, as today. `mc-version remove` deletes a jar of the
  store; a world still on it downloads it again at its next start, as today.
- The whitelist commands act on the folder of the guild of the running world. `checkGuild` already refuses them while
  the server runs a world of another guild. `mc-whitelist list` and the web panel show the list of the guild asked for,
  also while the server is stopped.
- On the web panel, changing the whitelist of the chosen guild while the server runs a world of another guild is
  refused, with the reason. With no guild chosen, the panel shows no whitelist. The console acts on the guild of the
  running world. *(Builder's call.)*
- A world "not in a guild" cannot be started: `mc-server start` says to `world move` it first. So the server always
  runs in a guild folder. *(Builder's call.)*
- A guild folder made after the migration (by `world new` or `world move`) gets `server.properties` and, with a custom
  jar, `plugins/`, `mods/` and `config/` copied from `MC_DIR`. Its whitelist, operators and bans start empty: the
  owner adds them from the console. Only the migration copies the old shared lists, so nobody loses access they had.
  *(Builder's call.)*
- When the bot leaves a guild, its folder and its worlds stay untouched, and come back if the bot is added again.

## The id of a world

Two guilds may both have a `survival` folder, so the folder name alone no longer names a world. Inside the bot, a world
is `<guildId>/<folder>`: the server, the backups, the busy map, the panel and the web panel use that string. Discord
users still type and see the folder or the name of a world of their own guild. The console and the web panel show the
guild name next to each world.

## Moving the old data

Once at start, before the world service is made, and only while no server runs (no `server.pid` with a live process).
It reads the old tables `world_info` and `world_access` and the file `MC_DIR/current-version`:

1. For each guild with at least one world: make `MC_WORLD_DIR/<guildId>/` and copy into it `whitelist.json`,
   `ops.json`, the ban lists, `usercache.json` and `server.properties` from `MC_DIR`, so nobody loses access.
   With a custom jar, also copy `plugins/`, `mods/` and `config/` if they exist.
2. For each world with exactly one guild: write its `bot-world.json` with its name and description from `world_info`
   and the version of `current-version`, so it does not jump to a newer version. Then move it to
   `MC_WORLD_DIR/<guildId>/<folder>`, and its backups from `.backups/<folder>` to `<guildId>/.backups/<folder>`.
3. A world with no guild or several guilds gets its `bot-world.json` the same way but stays where it is, with a
   warning on the console naming it and saying to use `world move`. On the console and the web panel it is listed as
   "not in a guild".
4. Nothing is deleted: the old shared files stay in `MC_DIR` and the old tables stay in the database. Dropping the
   tables and `current-version` is a later migration step, once every install has moved.

A world already under a guild folder is never moved again, so a failed or skipped move (a server was running) is
simply tried again at the next start: what was not moved stays at its old place, "not in a guild". The step is tried
on a copy of the real folders and database first.

## Server settings

- `server.properties` of a guild folder is made from the one of `MC_DIR` the first time the folder is made (by the
  migration or `world new`). After that each guild edits its own. *(Builder's call, not discussed: a base file with
  overrides per guild was the other way, more work for little use with one owner.)*
- The bot no longer stores the last world in `level-name`. It remembers the last `<guildId>/<folder>` started, for the
  whole bot and for each guild, used when `mc-server start` or `mc-version` names no world.
- `eula.txt` is written in each guild folder before the start, as `prepare()` does today for `MC_DIR`.
- `server.pid` stays in `MC_DIR`: there is still one server process at a time.
- The Java check before the start uses the Java version needed by the version of the world.
- From 1.18 the jar unpacks `libraries/` and `versions/` into the folder it runs in. Start it with
  `-DbundlerRepoDir=<MC_DIR>` so every guild shares one copy. Check this flag on a real jar before relying on it.
  If it does not work, or for Fabric and Paper launchers that download into their own folders, one copy per guild is
  accepted: a few tens of MB for each guild. *(Builder's call.)*

## The web panel

The world rows show the guild a world belongs to instead of the guilds allowed, and the version of the world. The
button "Allow for this server" / "Remove from this server" becomes a move to another guild. The version section
changes the version of a chosen world. The whitelist section shows the list of the chosen guild.

## Approaches

- **One server folder per guild, worlds inside it (picked)**: matches how the bot already scopes worlds to guilds, and
  Minecraft keeps every list apart by itself.
- One server folder per world: also keeps lists apart, but every world of a guild would need its own whitelist,
  which nobody asked for.
- Swapping `whitelist.json` in `MC_DIR` before each start and copying it back at the stop: less to change, but a bot
  killed mid-run leaves the lists out of step.

For the version of a world:

- **A file in the world folder, written at the first start (picked)**: the world carries its version through moves,
  copies and backups, and never upgrades by surprise.
- The same file, but a world without it always follows the newest release: no manual update, but a new Mojang
  release upgrades the world at its next start, for good.
- A column in the database: lost when a world is moved or copied by hand, or restored from an older backup.

## Not in this change

- Limiting the Minecraft commands to trusted guilds is a separate change.
- No world is ever shared live between guilds.

## Left to the builder

- How the id `<guildId>/<folder>` is carried through the types (`WorldInfo`, `WorldRecord`) and the commands.
- Where the last started worlds are stored.
- The texts of the commands and the help pages, in Vietnamese and English like the other help pages.
