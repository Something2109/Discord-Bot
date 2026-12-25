# Web panel: Tailwind, a sidebar and one page at a time

Status: approved by the owner on 2026-12-26.

## Why

The panel is one long page of eleven sections with 53 lines of hand-written CSS. The owner finds it primitive and
wants a modern look with Tailwind, a sidebar to move between the parts, and a header to change the Discord server.

## Goals

- Tailwind CSS 4, through its Vite plugin, replaces `style.css`.
- A sidebar shows one page at a time. Each page has its own address with React Router (`/minecraft/worlds`), asked
  for by the owner, so reload and back keep it. The server answers every address outside `/api` with the app.
- A header with the title of the page, the Discord server picker with its icon, the state of the Minecraft server,
  the name of the bot and a sign-out button.
- A dark look close to Discord, light when the system asks for it.
- From 375 px: the sidebar folds behind a menu button in the header.

## Non-goals

- No change of what the panel can do, of the commands it sends or of the API.
- No icon or component library: the icons are inline SVG.

## Anti-goals

- A section losing its loading, empty, error or pending state, or a button that stays enabled while a command runs.
- Horizontal scrolling of the page on a phone.

## Approaches

- **One page at a time** (chosen by the owner): short pages that are easy to find, like most dashboards. To see music
  and Minecraft together means changing page.
- Scroll to the section: everything stays visible on one page, but the page stays as long as today.

## The pages

| Group | Page (address) | Sections |
|---|---|---|
| Minecraft | Status (`/minecraft/status`) | `Minecraft` |
| | Console (`/minecraft/console`) | `ServerConsole` |
| | Whitelist (`/minecraft/whitelist`) | `Whitelist` |
| | Worlds (`/minecraft/worlds`) | `Worlds` |
| | Version (`/minecraft/version`) | `ServerVersion` |
| | Settings (`/minecraft/settings`) | `Settings` |
| Music | Player (`/music`) | `Music`, with its playlists |
| Discord | Words (`/discord/words`) | `Words` |
| | Images (`/discord/images`) | `Images` |
| | Servers (`/discord/servers`) | `Discord` |
| Tools | Command (`/command`) | `CommandBox` |

An unknown address opens Status. The sidebar marks Minecraft pages with a green dot while the server runs and
Music while a song plays.

## Rules kept

- `web/CLAUDE.md` forbade a CSS framework and a router without a reason: the owner asking for Tailwind and React Router
  is the reason, and the rules now name both.
- Changing the server still starts the forms and replies of the page empty.
- The state still loads every 5 seconds while the tab is shown.

## Left to the builder

The colours, the shared look of buttons, inputs, cards and tables (one place, `style.css` with Tailwind's `@layer`),
the icons, and how tables turn into cards on a phone.
