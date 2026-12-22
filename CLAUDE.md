# Project rules

For the whole repo. The web panel adds its own in `web/CLAUDE.md`.

## Code

- TypeScript strict. 2 spaces, double quotes, semicolons, at most 120 columns.
- At most 500 lines per file. Delete what is no longer used.
- Comments only say why.
- Log with `Logger`, never `console.log` outside the console interface.
- Prefer `type` over `interface`. Keep `interface` for what a class implements.
- Classes and components are `PascalCase`, functions and other modules `camelCase`. A file is named after what it exports; a command file after its command.
- A set of literals used in more than one place (surfaces, statuses, setting names) is an `as const` object or one union type, never retyped. A one-off string stays inline.

## Types and validation

- A shape is declared once; derive the rest with indexed access, `Pick` and `Omit`.
- Check data where it comes from outside: command options, `.env`, HTTP requests, files and remote services. Inside, trust the types.

## Boundaries

- Commands only read options and build the reply. The work and the storage live in `src/utils/`, shared by Discord, the console and the web panel.
- SQL stays in `src/utils/database/`. A change of the tables is a new migration step, never an edit of an old one.
- A command group does not import from another group; shared code moves to `src/utils/`.
- A deleted or renamed command keeps in mind the permission rules saved by its code.

## Errors

- Never swallow an error: log it, or tell the user who asked.
- A refused command replies with the reason.

## Before handing over

- `npm test` passes.
- For a bug, reproduce it with a test before fixing it.
- Try a change of the database on a copy of it first.
