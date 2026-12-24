# Minecraft worlds per guild

Draft of 2026-12-24, waiting for approval.

## Why

The bot runs one Minecraft server folder (`MC_DIR`) for every world. Minecraft reads `whitelist.json`, `ops.json`,
the ban lists and `server.properties` from the folder it runs in, never from the world, so every world shares them.
A Manage Server admin of any guild can start a world of that guild, add a name with `mc-whitelist add`, and that
player can then join the worlds of every other guild. The bot already ties each world to guilds (`world_access`), but
the files on the disk do not follow it.

## What

Each guild gets its own server folder, holding its worlds and the files Minecraft keeps beside them. The server runs
in the folder of the guild of the world it starts.

```
MC_WORLD_DIR/
  <guildId>/                  the folder the server runs in, for every world of this guild
    whitelist.json            one list for all the worlds of the guild
    ops.json, banned-players.json, banned-ips.json, usercache.json
    server.properties, eula.txt, logs/
    survival/                 a world: level.dat, region/...
    creative/
    .backups/<folder>/<id>/   the backups of its worlds
    .trash/
  survival/                   an old world no guild could be given (see Moving the old data)
MC_DIR/                       only the jars: versions/, current-version, the libraries
```

- The folder is named by the guild id, which never changes, not by its name.
- The server starts with `cwd = MC_WORLD_DIR/<guildId>`, `--universe .` (or the absolute folder) and
  `--world <folder>`. The jar stays in `MC_DIR`.
- Minecraft keeps the whitelist, operators and bans of each guild apart by itself. It stays their only source of
  truth: the bot reads `whitelist.json` of a guild folder and changes it only through the console commands, as today.
- Ops and bans are per guild too. It comes with the folder Minecraft runs in, not something to choose.

## Rules

- **A world belongs to exactly one guild.** Sharing a world between guilds is gone. Giving another guild the same
  world means copying it into that guild's folder from the console.
- `world new <guild> <folder> [name]`, console only, takes the guild when the world is made. The guild is given by id
  or name, with suggestions.
- `world allow` and `world deny` are replaced by `world move <world> <guild>`, console and web panel only. It moves the
  folder and its backups to the folder of the other guild. It is refused while the world runs or is being copied, or
  if the other guild already has a world with the same folder name.
- On Discord a guild only ever sees and acts on the worlds in its own folder, as today with `guildScope`.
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
- When the bot leaves a guild, its folder and the names of its worlds stay. They come back if the bot is added again.
  The world rows must not be deleted together with the guild row.

## The id of a world

Two guilds may both have a `survival` folder, so the folder name alone no longer names a world. Inside the bot, a world
is `<guildId>/<folder>`: the server, the backups, the busy map, the panel and the web panel use that string. Discord
users still type and see the folder or the name of a world of their own guild. The console and the web panel show the
guild name next to each world.

## Database

A new migration step (14), never an edit of an old one:

- `world_info` gets a `guild_id` column, `''` for every world at first, and the key `(guild_id, folder)`. It does not
  reference `guild(id)`, so leaving a guild keeps the names of its worlds.
- `world_access` is kept, only read by the move of the old data below. Dropping it is a later step.
- A world gets its guild in the database only when its folder has been moved (below), in the same go. So the database
  and the disk always agree: `guild_id = ''` means the folder is still at its old place `MC_WORLD_DIR/<folder>`, and
  the world is "not in a guild". *(Builder's call.)*

`''` must never match a direct message on Discord: `guildScope` gives `''` for a command without a guild, so the lookup
has to refuse an empty guild id instead of matching it.

## Moving the old data

Once at start, after the database step, before the world service is made, and only while no server runs (no
`server.pid` with a live process):

1. For each guild with at least one world: make `MC_WORLD_DIR/<guildId>/` and copy into it `whitelist.json`,
   `ops.json`, the ban lists, `usercache.json` and `server.properties` from `MC_DIR`, so nobody loses access.
   With a custom jar, also copy `plugins/`, `mods/` and `config/` if they exist.
2. Move each world `MC_WORLD_DIR/<folder>` to `MC_WORLD_DIR/<guildId>/<folder>`, and its backups from
   `.backups/<folder>` to `<guildId>/.backups/<folder>`, then set its `guild_id`. A world whose move is not done yet,
   because a server was running or a move failed, stays "not in a guild" and is moved at a later start.
3. Leave the worlds without exactly one guild where they are and log a warning that names each of them and says to
   use `world move`. On the console and the web panel they are listed as "not in a guild".
4. Files moved are never deleted: the old shared files stay in `MC_DIR` until the owner removes them.

A failed move stops the migration with the error logged, and leaves what was not moved at its old place, so the next
start can try again. The step is tried on a copy of the real folders and database first.

## Server settings

- `server.properties` of a guild folder is made from the one of `MC_DIR` the first time the folder is made (by the
  migration or `world new`). After that each guild edits its own. *(Builder's call, not discussed: a base file with
  overrides per guild was the other way, more work for little use with one owner.)*
- The bot no longer stores the last world in `level-name`. It remembers the last `<guildId>/<folder>` started in its
  own settings, used when `mc-server start` names no world.
- `eula.txt` is written in each guild folder before the start, as `prepare()` does today for `MC_DIR`.
- `server.pid` stays in `MC_DIR`: there is still one server process at a time.
- From 1.18 the jar unpacks `libraries/` and `versions/` into the folder it runs in. Start it with
  `-DbundlerRepoDir=<MC_DIR>` so every guild shares one copy. Check this flag on a real jar before relying on it.
  If it does not work, or for Fabric and Paper launchers that download into their own folders, one copy per guild is
  accepted: a few tens of MB for each guild. *(Builder's call.)*

## The web panel

The world rows show the guild a world belongs to instead of the guilds allowed. The button "Allow for this server" /
"Remove from this server" becomes a move to another guild. The whitelist section shows the list of the chosen guild.

## Approaches

- **One server folder per guild, worlds inside it (picked)**: matches how the bot already scopes worlds to guilds, and
  Minecraft keeps every list apart by itself.
- One server folder per world: also keeps lists apart, but every world of a guild would need its own whitelist,
  which nobody asked for.
- Swapping `whitelist.json` in `MC_DIR` before each start and copying it back at the stop: less to change, but a bot
  killed mid-run leaves the lists out of step.

## Not in this change

- The Minecraft version stays shared: `mc-version install` / `update` from one guild still changes it for all.
  Limiting the Minecraft commands to trusted guilds is a separate change.
- No world is ever shared live between guilds.

## Left to the builder

- How the id `<guildId>/<folder>` is carried through the types (`WorldInfo`, `WorldRecord`) and the commands.
- Where the last started world is stored.
- The texts of the commands and the help pages, in Vietnamese and English like the other help pages.
