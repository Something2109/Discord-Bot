# Discord-Bot

## Features

- Playing music from the Youtube url with the `/music` commands.
- Controlling the minecraft server throught the `/mc-server` commands.

## Install

### Presiquite

1. Install [Nodejs](https://nodejs.org/en) 22.13 or newer to create the runtime environment to run the bot (the data is saved with its built-in SQLite).
2. Register your own bot from the [Discord's Developer Portal](https://discord.com/developers/applications) and write down the bot's token and id. Invite it to your server and mark down the server's guild id.
3. To run the minecraft server, you must install [Java](https://www.java.com/en/) and download the [Minecraft Server](https://www.minecraft.net/en-us/download/server) jar file to your computer/server.
4. This is the [Ngrok](https://ngrok.com/) version of the bot, so make sure to download it (it's recommended to install this as a service to your computer/server to make sure it always runs when the bot is running, read how to do it from [here](https://ngrok.com/docs/secure-tunnels/ngrok-agent/installing-as-a-service/)). If you want to install the non-Ngrok version, please change to the `non-ngrok` branch.

### Install

1. Download the source code and extract it where you want.
2. Create your `.env` file based on the `.env.example`. Make sure to fill all the required field in the file.
3. Run the `npm install` command in the source code's directory to install the required package.
4. Run the `npm run compile` to compile the source code to the the javascript code to run.

## Run

To start the bot, run the command `npm run start` in the directory of the bot. Make sure the bot update all the commands to the discord remote server.

The data of the servers is saved in `database/bot.sqlite`. If you used an older version that saved it in json files, they are imported the first time the bot starts and moved to `database/json-backup`.

## Console commands

The bot can also be controlled from the terminal it runs in. Type `help` to see the commands.

The commands for a server (music, word ranking) run for the server chosen with the `guild` commands, so its id does not have to be typed every time:

- `guild list`: list the servers the bot is in, with their numbers.
- `guild use <number|name|id>`: choose a server. Its name is shown in the prompt.
- `guild current`: show the chosen server.
- `guild clear`: clear the choice.

When the bot is in only one server, that server is used without choosing it.

## Minecraft worlds

The world folders in `MC_WORLD_DIR` are the worlds of the server: a folder with a `level.dat` is a world, an empty folder a new world the server generates on its first start. The bot saves a name, a description and the servers allowed to start each world, managed with the `world` commands:

- `world list`, `world info <world>`: everyone. On Discord, members see the worlds of their server and admins see all of them.
- `world rename <world> <name>`, `world describe <world> <description>`: needs Manage Server on Discord, only for the worlds of that server.
- `world allow <world>`, `world deny <world>`: needs Manage Server. On Discord a server can only take a world no other server uses; sharing a world is done from the console.
- `world new <folder> [name]`, `world delete <world>`: console only. Deleting moves the folder to `.trash` in the world directory.

The world names are suggested while typing: the Discord autocomplete, and the Tab key in the console.

## Tests

Run `npm test` to compile the bot and run the tests.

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
