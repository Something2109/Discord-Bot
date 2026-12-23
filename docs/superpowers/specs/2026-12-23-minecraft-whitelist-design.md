# Whitelist of the Minecraft server

Approved on 2026-12-23. Last of three Minecraft parts, after the chat bridge and the live backup.

## Why

`mc-server cmd whitelist add` only says the command was sent, so a misspelled name goes unseen. Minecraft also keeps the
whitelist off by default: adding names then keeps nobody out, and nothing tells it.

## What

- `mc-whitelist add <name>` and `remove <name>` wait for the answer of the server and tell the real result, with a
  reminder while the whitelist is off. The names to remove are suggested.
- `mc-whitelist list` shows the players and if it is on, also while the server is stopped. Everyone can use it.
- `mc-whitelist on` warns when the list is empty. `off` only from the console and the web panel (picked over allowing
  it on Discord): the list is shared by every Discord server, and one admin must not open the server to strangers.
- The changes need Manage Server, the server online, and on Discord a guild allowed to use the running world.
- The web panel has a section to see and change it.

## Approaches

- **Send the command and read the answer (picked)**: Minecraft finds the account of a name itself.
- Writing `whitelist.json`: works with the server stopped, but the bot must find the accounts itself.

## Limits

A player removed while playing is not kicked, unless `enforce-whitelist` is set in `server.properties`. Operators always
get in. The answers are the English ones of Minecraft 1.13 and newer; without a known answer, the bot says so.
