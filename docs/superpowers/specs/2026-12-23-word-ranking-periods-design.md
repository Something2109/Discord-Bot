# Word ranking: periods, cooldown and exemptions

Approved on 2026-12-23.

## Why

The ranking only has all-time totals, so it stops changing. One message repeating a word 100 times counts 100, every
message with a word gets a reply, and no channel or role can be left out.

## What

- `word-ranking ranking` takes a `period`: `all` (as before), `week` (from Monday) or `month`, in the time zone of the
  computer running the bot. What was counted before the update has no date: it is only in `all`.
- `word-ranking cooldown <seconds>`, for each server, 0 (off) by default, a day at most. While it lasts, a word a user
  already said is neither counted nor answered (picked over answering without counting: the bot would spam along).
  A word repeated in one message counts once. It starts at the last counted time, and restarting the bot ends it.
- `word-ranking exempt add|remove|list`: a message in an exempt channel or its threads, or from someone with an exempt
  role, is neither counted nor answered. The earlier counts stay. `@everyone` cannot be exempt.
- Everyone can see the ranking and the exempt list, changes need Manage Server.
- The web panel shows the rankings and changes the cooldown and the exempt list. The console has the commands too.

## Approaches

- **A count for each day next to the total (picked)**: the totals stay, and any period can be read from the days.
- Resetting the counts each week: simpler, but the totals are lost.

## Storage

Version 8 of the database: `word_day` (guild, word, user, day, count), `word_rule` (guild, cooldown) and `word_exempt`
(guild, kind, target). The days follow a renamed word and go with a removed one, like the totals.
