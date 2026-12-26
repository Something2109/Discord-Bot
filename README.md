# Discord-Bot

## Features

- Playing music from a YouTube link, a YouTube playlist (the first 100 songs), a SoundCloud track or set (also the `on.soundcloud.com` links of the app; tracks only for Go+ or blocked in the country are left out), a link of an audio file (`.mp3`, `.ogg`, `.opus`, `.m4a`, `.aac`, `.flac`, `.wav`, `.webm`; never one of this computer or its network), a file attached to the `file` option of `/music add` on Discord (it expires after a while, so it is not one to save in a playlist) or keywords searched on YouTube with the `/music` commands, with no API key or account. `/music panel` shows the song playing with buttons to pause, skip, stop and loop, and `/music list` the queue with pages and a menu to remove a song. `/music shuffle` mixes the queue once, and `/music seek 1:30` plays the song from another time (`90`, `1:30` or `1:02:03`), up to about 10 seconds earlier as YouTube cuts the audio in parts; on SoundCloud the bot reads the song up to that time, so a long one takes a few seconds.
- Keeping the music through a restart of the bot: the song playing, where it was, the queue and the loop of each server are saved every 5 seconds and when the bot stops. The bot does not join by itself: once someone brings it to a voice channel, like with `/music join`, it goes on from there. `/music stop`, `/music leave` or everyone leaving the channel still clears them.
- Each source of songs is a `MusicSource` in `src/utils/music/sources/`: the player only knows that interface and the list of sources in `MusicLibrary.ts`, so a new source is one file there and one line in that list.
- Saving playlists for each server with `/music playlist`: `save <name>` keeps the song playing and the queue, or the songs of a link (the first 100 of a Youtube playlist), `play <name>` adds them to the queue, and `list`, `show` and `remove` manage them. Everyone can save a new one, but replacing (`replace`) and removing need Manage Server. The case counts: `Rock` and `rock` are two playlists. A server has at most 50 playlists of 500 songs.
- Keeping the songs played in each server: `/music history` lists them, the last one first, with who asked for each and a menu to add one again, and `/music top` shows the songs played the most and who asked for the most, of all time or with `period` only this `week` or `month`. A song counts once it starts playing, and not again for a loop or a seek.
- Going on with the music when the queue ends: `/music autoplay on` plays random songs of the saved playlists, or of one with `playlist`, those not played for long first. It is off by default, and `/music autoplay off` turns it off.
- Voting to skip a song: `/music voteskip true`, with Manage Server, makes more than half of the listeners press Skip. Who added the song and Move Members still skip it alone, and while others listen only Move Members can stop, leave, seek or skip several songs. Off by default; the console and the web panel never vote.
- Controlling the minecraft server throught the `/mc-server` commands. `/mc-server status` shows a panel with buttons to start, stop and choose the world, kept up to date as the server starts, stops and players join or leave.
- Choosing a time to play with `/mc-server plan new 20:00` (or `20h30`, or `28/12 20:00`, in the time zone of the computer running the bot): people join with a button, and at that time the bot starts the server and tags them in the channel. `plan list` shows the plans to come, and `plan cancel` cancels one, for who made it or Manage Server. A plan nobody joins starts nothing, and one the bot missed by more than 30 minutes does not start the server.
- Sharing the chat of the game with a Discord channel: `/mc-server chat true` in the channel, `false` to stop, with Manage Server. The channel sees what the players write, who joins, leaves, dies and makes an advancement (the messages of vanilla Minecraft, unless the game rules of the world hide them), and everyone who can write in the channel talks to the players, even out of the whitelist. It works while the server runs a world the Discord server is allowed to use.
- Posting a summary of the week in a channel, every Monday from 9:00 in the time zone of the computer running the bot: who played and who died the most in the Minecraft worlds of the server, the songs played the most and who said the most tracked words, from Monday to Sunday. `/summary on` in the channel starts it from the next Monday and `/summary off` stops it, both with Manage Server; `/summary show` shows the last week at any time. If the bot was off at that time, it posts once it is back. Nobody is pinged, and a week with nothing to tell is skipped.
- Looking up PC parts of [PC Builder](#pc-builder), a separate project, with the `/pc` commands: `/pc search 5600X` finds the parts by name, of one kind with `product`, `/pc part` shows the specifications and prices of one, and `/pc build` shows the parts of a build shared with a link, its price and its compatibility problems.

## Install

### Presiquite

1. Install [Nodejs](https://nodejs.org/en) 22.22.2 or newer (or 24.15.0 or newer) to create the runtime environment to run the bot (the data is saved with its built-in SQLite).
2. Register your own bot from the [Discord's Developer Portal](https://discord.com/developers/applications) and write down the bot's token and id. Invite it to your server and mark down the server's guild id.
3. To run the minecraft server, install [Java](https://adoptium.net/) in the version the Minecraft release needs. The bot downloads the latest release server from Mojang when there is no jar, and the `mc-version` commands change it.
4. To let players join from outside your network, open the server port yourself: port forwarding, or a tunnel like [playit.gg](https://playit.gg/) or [Tailscale](https://tailscale.com/) running on its own. Put the address players use in `MC_ADDRESS`, the bot shows it in `/mc-server status`.
5. Music plays the WebM/Opus audio of Youtube as it is, which needs nothing more. SoundCloud, audio files and a video without it need FFmpeg to convert them: the `ffmpeg-static` package downloads it with `npm install`. If a song reports "FFmpeg/avconv not found", run `npm rebuild ffmpeg-static`, or install FFmpeg in the `PATH`. For videos asking to sign in, put the cookies exported from your browser in `youtube.cookie.json`.

### Install

1. Download the source code and extract it where you want.
2. Create your `.env` file based on the `.env.example`. Make sure to fill all the required field in the file. The bot checks it when it starts: it stops on a missing token, and warns about a bad value, using the default instead.
3. Run the `npm install` command in the source code's directory to install the required package.
4. Run the `npm run compile` to compile the source code to the the javascript code to run.

## Run

To start the bot, run the command `npm run start` in the directory of the bot. Make sure the bot update all the commands to the discord remote server.

The data of the servers is saved in `database/bot.sqlite`. If you used an older version that saved it in json files, they are imported the first time the bot starts and moved to `database/json-backup`.

The database is copied to `database/backups` once a day while the bot runs, and before a new version of the bot changes its tables. The 7 newest copies are kept. They are on the same disk: set `BACKUP_DIR` to also [copy them to another one](#copies-on-another-disk). To go back to one:

1. Stop the bot.
2. Move `database/bot.sqlite` away, with `database/bot.sqlite-journal` if there is one.
3. Copy the backup to `database/bot.sqlite` and start the bot.

### As a Windows service

To start the bot with Windows and again after a crash, install it as a service with [NSSM](https://nssm.cc) in the `PATH`, from an administrator PowerShell:

```powershell
npm run compile
.\scripts\service.ps1 install
Start-Service DiscordBot
```

`Stop-Service DiscordBot` sends Ctrl+C, so the bot stops the Minecraft server and saves the world, like in a terminal. The output goes to `log/service.log`. A service has no console to type in: use the web panel instead. `.\scripts\service.ps1 remove` removes it.

The service runs as the system account: set `mc.java` to the full path of java if it is only in your own `PATH`.

If the bot is killed without stopping the server, its java keeps running. The bot keeps its pid in `<MC_DIR>/server.pid`, warns about it at the next start, and does not start a second server on the same world while it runs.

When someone says a banned word, the bot answers with one of the messages of the server, picked at random. `/word-ranking` has `word` to add, change and remove the tracked words, `reply` to manage the messages, `bound` to bind messages to words (many at once, separated by commas) and see the bindings, and `ranking`. A word only matches on its own, unless `word add` or `word edit` turns on `anywhere`, to also find it inside other words (`bad` in `badge`), `disguised`, to also find it stretched or split (`baaad`, `b.a.d`), or `lookalike`, to also find it with some or all of its accents left out (`ngoc` for `ngốc`, but not `ngọc`) or with digits and symbols for letters (`b4d`, `b@d`). A number alone never counts as a word. They can find too much: with `disguised`, `god` also finds `good`, with `anywhere` too, `an` finds `la nam`, and with `lookalike`, `ngốc` also finds a name typed `ngoc`, so combine them only for long words. In the console, put a phrase in quotes: `word-ranking word add "two words" true`. Changing words, messages or bindings needs Manage Server. On Discord, type part of a message in the number fields of `reply` and `bound` to find it; `reply list <text>` and the search box of the web panel filter the list. A message bound to a said word is preferred, else one bound to no word is picked. A message can also send an image: put it in the `images` folder, upload it on the web panel, or copy it with the console command `image add <path>` (png, jpg, gif or webp, 8 MB at most, shared by every server; a file whose bytes are not of its extension is refused). `image list` and `image delete` manage them, and the web panel manages the words, messages and bindings too. Without any, it says "Stop saying the banned word". `/word-ranking mention add` tags users in place of the author when a word is said; such a word is answered only by its own messages, or with the tags alone. `/word-ranking chance set <percent>` answers only that part of the times, still counting every time, 1% until it is set and 100 for every time; like the cooldown, with `word`, `user` or both it is only for them, the closest one applying (a user for a word, the user, the word, then the server), and `chance remove` and `chance list` manage them. With several words in a message the highest chance applies, and a silent bot starts no cooldown.

`/word-ranking ranking` shows all the time, or with `period` only this `week` (from Monday) or this `month`, in the time zone of the computer running the bot; what was counted before version 8 of the database is only in the total. Two limits need Manage Server: `/word-ranking cooldown set <seconds>` keeps the bot silent that long after an answer, for every word and everyone, 0 for no limit; with `word` only that word waits, for everyone, with `user` only that user waits, and with both only that word of that user. The closest one applies (a user for a word, the user, the word, then the server). Whatever the cooldown, each word of a user counts once in that time. `cooldown remove` and `cooldown list` manage them; and `/word-ranking exempt add` leaves out a channel with its threads, or a role. A message left out by either is not answered. `exempt remove` and `exempt list` manage them. In the console, leave out an option with `""`: `word-ranking ranking "" "" week`. The web panel shows the rankings and changes the limits too.

`/word-ranking help` explains, in Vietnamese or with `language: en` in English, how a message is handled, and with `topic` each group of commands in detail, with its commands read from the code. `/music help`, `/mc-server help`, `/mc-version help`, `/mc-whitelist help` and `/world help` do the same for their groups; a group gets one with `defineHelp` of `src/utils/command/groupHelp.ts`, and a test fails if one of its commands is in none of its topics. `/word-ranking check <text> [user]` tells what the bot would do with a message and why, without counting it: the words found, how long a cooldown has left, the chance, the replies it may pick and who is tagged, by the exemptions of the channel it is run in.

On Discord, the music can only be controlled from the voice channel the bot plays to while someone listens there (Move Members can take it), and stopping the Minecraft server while players are in it needs Manage Server.

## Console commands

The bot can also be controlled from the terminal it runs in. Type `help` to see the commands.

The commands for a server (music, word ranking) run for the server chosen with the `guild` commands, so its id does not have to be typed every time:

- `guild list`: list the servers the bot is in, with their numbers.
- `guild use <number|name|id>`: choose a server. Its name is shown in the prompt.
- `guild current`: show the chosen server.
- `guild clear`: clear the choice.

When the bot is in only one server, that server is used without choosing it.

## Command permissions

Discord lets a server limit only a whole slash command, like `/music`, from Server Settings > Integrations. To turn off or limit one subcommand, each server sets its own rules with the `permission` commands. They need Administrator on Discord, and run for the chosen server on the console and web panel.

Each command has a code: `music.skip`, a whole group `music.*`, or every command `*`. The closest code wins, so `music.*` can be off while `music.list` is on.

- `permission list`: every code and what applies to it in this server, in pages on Discord.
- `permission disable <code>`, `permission enable <code>`: a command turned off is hidden from the slash commands of the server, and its old buttons are refused.
- `permission roles <code> <roles>`: like `permission roles mc-server.cmd @Mod, @Admin`. Only these roles (and the administrators) can run it, in place of its usual permission. `everyone` goes back to the usual permission.
- `permission reset <code>`: remove the rule of the code.
- `permission where <code>`: console and web panel only, the servers that set a rule for the code.

The `permission` commands themselves cannot be turned off or limited, so nobody is locked out.

When the bot starts, it removes the rules of the commands that do not exist anymore, unless some commands could not be loaded.

## Settings

`.env` gives the settings. The Minecraft ones can also be changed while the bot runs, from the console or the web panel, and are kept in the database over the `.env` value:

- `config list`: every setting, its value, and where it comes from (default, env or set). Secrets are hidden.
- `config set <name> <value>`: like `config set mc.timeout 10` or `config set mc.max_memory 6G`. The value is checked the same way as in `.env`.
- `config reset <name>`: go back to the `.env` value.

The java program, memory and GUI of a running server change from its next start. The token, folders and web panel are only read at the start, from `.env`.

## Minecraft server

The bot runs the server as a child process. It knows the server is ready, and who joins or leaves, from the server log, and stops it after `MC_TIMEOUT` minutes without players. When the bot exits, it stops the server first so the world is saved.

The version of the server is managed with the `mc-version` commands, downloading from the official version list of Mojang:

- `mc-version current [world]`: the version of a world, the latest release, and the Java version found and needed.
- `mc-version list [snapshots]`: the 20 newest releases, or all versions with snapshots.
- `mc-version install <version> [world]`, `mc-version update [world]`: put a world on a version or the latest release, while the server does not run it. They need Manage Server on Discord. Going back to an older version is only allowed from the console, since Minecraft cannot load a world saved by a newer version.
- `mc-version cached`, `mc-version remove <version>`: console only, list the downloaded versions and delete one to free space.

Each world keeps its own version, set to the latest release at its first start. Without `world`, these commands take the last world started in that Discord server, or its only one.

Each version is downloaded once into `<MC_DIR>/versions/<version>/`, so switching back to it needs no download, not even Mojang. Its SHA-1 is checked before use, and a damaged jar is downloaded again. A jar set in `MC_DIR` (like Paper or Fabric) is used as it is and never changed.

Before starting, the bot checks that the java program (`mc.java`) is recent enough for the installed version.

`mc-server log [lines]` shows the last lines of the server (console and web panel), and the web panel follows the log live. `mc-server cmd <command>` runs a command in the server console, like `mc-server cmd whitelist add Steve`. The console and web panel can run any command. On Discord it needs Manage Server, works only while the server runs a world of that guild, and allows only `list`, `say`, `whitelist add/remove/list`, `time set/query` and `weather`, since the server console runs as op.

`mc-server stats [player]` shows who played the most this week, this month and of all time in the worlds of the Discord server, or the times of one player; the web panel has them on its Players page. The bot counts since version 15 of the database, by the name in the game, and saves the times every minute. It also shows who died the most, counted since version 19 from the death messages of the game: a world whose game rules hide them counts none. A world moved to another Discord server leaves its past times to the old one.

Who can join is managed with the `mc-whitelist` commands, and in the web panel:

- `mc-whitelist list`: the players, and if the whitelist is on. Everyone can use it, also while the server is stopped.
- `mc-whitelist add <name>`, `mc-whitelist remove <name>`, `mc-whitelist on`: need Manage Server on Discord, and the server online with a world of that Discord server. They tell the real answer of the server.
- `mc-whitelist off`: only from the console and the web panel.
- `mc-whitelist request <name>`: on Discord, for everyone, asks to join as a player. Manage Server approves or refuses it with a button. Approving links the player to the Discord account and adds it to the whitelist, or shows a button to add it later if the server is stopped. Anyone can type any name, so check it is really theirs. The weekly summary and `/mc-server stats` then show the account next to the player.
- `mc-whitelist links`: which player each user is, and the requests waiting. `mc-whitelist unlink [user]` removes your link, or the one of someone else with Manage Server; the whitelist stays the same.

Minecraft keeps the whitelist off by default: until it is turned on, everyone can join. Each Discord server has its own list, with its own operators and bans, shared by all its worlds. Operators always get in, and a player removed while playing is not kicked, unless `enforce-whitelist` is set in `server.properties`.

## Minecraft worlds

Each Discord server has a folder named by its id in `MC_WORLD_DIR`, and each folder in it is a world of that Discord server: with a `level.dat` it is an existing world, empty a new one the server generates on its first start. The version, name and description of a world are in its `bot-world.json`, so they follow it when it is copied, moved or restored. The worlds are managed with the `world` commands:

- `world list`, `world info <world>`: everyone. On Discord, members see the worlds of their server and admins see all of them.
- `world rename <world> <name>`, `world describe <world> <description>` (`none` removes it): needs Manage Server on Discord, only for the worlds of that server.
- `world move <world> <guild>`: console and web panel only. Moves a world and its backups to another Discord server, while it does not run. An old world directly in `MC_WORLD_DIR`, in no Discord server, needs it before it can start.
- `world backup <world>`, `world restore <world> <backup>`: need Manage Server on Discord, only for the worlds of that server. A world can be backed up while the server runs it, but the server must be stopped to restore it. Restoring moves the current world to `.trash` first. `world backups <world>` lists them.
- `world new <guild> <folder> [name]`, `world delete <world>`: console only. Deleting moves the world and its backups to `.trash` in the folder of the Discord server.

When the server stops cleanly, the bot backs up the world it ran, and keeps the newest `MC_BACKUPS` (5) of each world, or `config set mc.backups`; 0 only backs up by hand. While someone plays, it also backs up the running world every `MC_BACKUP_INTERVAL` (30) minutes, or `config set mc.backup_interval`, 0 to never, and keeps the 3 newest of these apart from the others. Backups are whole copies in `.backups` in the folder of the Discord server: each takes the size of the world, and they do not protect against losing the disk, unless they are also copied to another one.

The world names are suggested while typing: the Discord autocomplete, and the Tab key in the console.

### Copies on another disk

Set `BACKUP_DIR` in `.env`, or `config set backup.dir <folder>` in the console, to the full path of a folder on another disk or synced by an app like Google Drive. Make the folder first: the bot never does, so a disk that is not plugged in is not mistaken for an empty one. Every 5 minutes, the bot copies there the backups it does not have yet:

- `worlds/<server id>/<world>/`: the backups of each world, as many as are kept here.
- `database/`: the 7 newest backups of the database.

An old copy is only removed once newer ones replace it, so a world deleted, moved to another Discord server or lost with its disk keeps its last copies, to remove by hand. A backup made while the bot stops is copied at its next start. A problem, like a full disk, is in the log of the bot, which tries again. As a Windows service, the system account may not see the drive letters of your own account, like the ones of the network or Google Drive.

To restore a world from a copy, put its folder back in `<MC_WORLD_DIR>/<server id>/.backups/<world>/` and use `world restore`. For the database, follow the steps of its backups.

## PC Builder

The `/pc` commands ask the API of a running PC Builder. Set `PC_API` in `.env`, or `config set pc.api <address>` in the console, to its address: `http://localhost:5000/api` for its backend on the same computer. Without it, or while PC Builder is turned off, only these commands stop working, and they tell why.

`/pc build` takes a link made with the Share button of PC Builder, or the id at its end. The bot only reads the id and always asks the address of the setting, never the one of the link.

`/pc part` also shows what each shop asks for the part, and `/pc build` adds up the cheapest shop having each part in stock, telling when some have no price. The prices are the ones PC Builder read from the shops, with their date; an older PC Builder without them shows none.

## Tests

Run `npm test` to check the web panel with ESLint (`npm run lint`), compile the bot and run the tests. GitHub Actions runs them on every push, on Windows and Linux with Node 22.22.2 and 24.

## Web panel

Set `WEB_PORT` and `WEB_TOKEN` (at least 12 characters) to open a control panel at `http://localhost:<WEB_PORT>`. It listens only on this computer until `WEB_HOST` is set, like to the Tailscale IP of the computer to open it from your other devices: the panel is plain HTTP, so on a shared Wi-Fi others could read the token. It shows the Minecraft server with its console, version, settings and worlds, the music player and who is in voice in each Discord server (add and remove songs, see the queue with pictures and pages, make the bot join or leave a voice channel), and runs the commands as the bot owner, with the same buttons and menus as on Discord.

- It only answers the local network, link-local addresses and Tailscale (100.64.0.0/10), checked on the connection itself, and needs the token for every request; an address is locked for a minute after 5 wrong tokens.
- It cannot change `mc.java`, the program the bot runs to start the server, nor `backup.dir`, where the backups are copied: only the console can, so the token alone never runs a program of its choice or sends the data to a place of its choice. An error inside a command shows only in the log of the bot, not on the page.
- It runs the commands of the `web` surface: every command except those kept for the console (`surfaces: ["cli"]`), like `exit`, `mc-server cmd`, `world delete` or `mc-version remove`. Each command run is logged with the address.
- The Discord information comes from the gateway cache of the bot, never from the Discord API, so the panel refreshing every few seconds cannot hit the rate limits.

The page is a React app in `web/`, built by `npm run compile` into `dist`. The types of the API it shares with the bot are in `src/utils/web/types.ts`. To change only the page while the bot runs, run `npm run build:web` and reload the page: the bot serves the new files without a restart. `npm run compile` empties `dist` first, so stop the bot before it.

## Adding a command

Each file in `src/commands` is a command and each folder a group of subcommands. A file exports its command with `defineCommand`, which works on Discord and in the console:

```ts
export default defineCommand<{ number?: number }>({
  name: "skip",
  description: "Skip to the next songs in the queue",
  options: [{ name: "number", description: "The number of songs", type: "integer" }],
  guild: true, // needs a server: where it was sent, or the one chosen in the console
  run: (context) => `Skipped ${context.options.number ?? 1} songs`,
});
```

Files starting with `_` are not commands: `_group.ts` gives the description and title of its folder and can hold the code its commands share.

### Buttons and menus

A reply can have buttons and a menu, each running another command as if the user who clicked had typed it:

```ts
return {
  description: "Now playing: ...",
  buttons: [
    { label: "Pause", command: "music pause" },
    { label: "Stop", command: "music stop", style: "danger" },
  ],
  select: {
    placeholder: "Choose a world",
    command: "mc-server start", // the chosen value is added as the last option
    choices: [{ name: "Survival", value: "survival" }],
  },
};
```

The command checks its permission and guild for the user who clicked, and its result replaces the message of the button, or comes as a new message with `newMessage: true`. The command is kept in the button itself, so the buttons still work after the bot restarts; a command line can be at most about 90 characters. In the console, the buttons and menu are shown as the commands to type.
