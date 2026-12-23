# Minecraft chat bridge

Approved on 2026-12-23, talking in both directions. First of three Minecraft parts: backing up while the server runs and
the whitelist come after, each with its own design.

## Why

People on Discord and in the game cannot talk to each other. The bot only tells who joins and leaves, in the channel of
the last command, and forgets it when it restarts.

## What

- `mc-server chat true` links the channel it is sent in, `false` unlinks the server. Only on Discord, needs Manage
  Server. A Discord server links one channel, kept after a restart and removed with the server.
- Game to Discord: `**Steve**: hello`, who joins and leaves, and the deaths of vanilla Minecraft. Lines are sent together
  about every second. When the linked channel already gets the updates of the server, joining and leaving are not told
  twice.
- Discord to game: `[Discord] Name: text`, at most 256 characters, an attachment is `[image]` or `[file]`. Everyone who
  can write in the channel can talk, also out of the whitelist. Messages of bots are left out.
- Only the Discord servers allowed to use the running world are linked to it, both ways.

## Safety

- The chat of the game cannot ping anyone nor format the message; the chat of Discord is only text in `tellraw`, never a
  command.
- A line typed by a player cannot pass for a join, a leave or a death.

## Approaches

- **Read the server log and write to its console (picked)**: works with the vanilla server the bot downloads.
- A plugin or a mod: more events, but the vanilla server cannot load it.
- RCON: no chat from the game, so the log would still be read.

## Limits

The deaths are found by the words of the vanilla English messages, so those of mods are not told. Accents need the
server to write UTF-8: the bot asks java for it, from the next start of the server.
