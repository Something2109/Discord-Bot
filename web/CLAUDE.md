# Web panel rules

For the React app in `web/` and the API types it shares with the bot (`src/utils/web/types.ts`).

## Code

The rules of the root `CLAUDE.md` apply too. In addition:

- Type the props of every component.
- Components are `PascalCase.tsx`, hooks `useSomething.ts`.
- One component per file, with a named export.
- What the server sends lives in `src/utils/web/types.ts`; never copy those types.
- Do not check again in the page what the bot already checks (tracked words, duplicates, image names). Show the reply or error of the bot. Input limits such as `maxLength` are fine.
- Map a value only where it leaves the app, like the id of a reply to its number in a command.

## API access

- Components never call `fetch`. They call functions of the API module.
- The API module is plain async functions without React hooks. Hooks live in their own files.
- The token only travels in the `Authorization` header, never in a URL.

## State and components

- Keep state in the smallest component that covers everything using it. Each section owns its own command, pending state and reply.
- Keep what the user selected by id, apart from the data, so a reload of the state does not lose it.
- A one-line handler that only sends an event or sets one state is inline; anything longer is a named function in the component.
- Name a filtered or sorted array before mapping it in JSX.
- No refs to open, close or drive another component.

## What the user sees

- Every section handles loading, empty, error and pending. A failed request is shown, never swallowed.
- While a command runs, the buttons and inputs that would send another one are disabled.
- A destructive action asks to confirm and uses the `danger` style. At most one `primary` button per form.
- Text is in English, in sentence case.
- Use real controls (`button`, `label`, `form`) and give every input a name a screen reader can read; a placeholder is not one.
- Usable from 375 px to desktop without horizontal scrolling of the page.
- Never build HTML from data of the bot: no `dangerouslySetInnerHTML`.

## Before handing over

- Try the changed screens in a browser, with a copy of the database, including an error and an empty state.

## Not used here

Keep the app small. Do not add these without a reason that the current code cannot meet: TanStack Query, React Hook Form, Zod, a state library, a UI component library, i18n, mock servers.

## Look and pages

- Style with Tailwind CSS. The colours and the shared look of buttons, inputs, cards and tables live once in `style.css`; components add utilities for their own layout.
- Each page of the sidebar has its own address with React Router, listed once in `pages.ts`. The server answers every address outside `/api` with the app.
- A list is a `DataTable`, on TanStack Table: its columns say which sort, and it takes the search and the pages. Its cells are called, not mounted, so what is typed in a cell stays across the reloads of the state. A page holds the rows that fit the screen, and a page of one card fills the screen, so the pages of its table stay at the bottom.
- A page in parts uses `Tabs`, each tab at its own address.
