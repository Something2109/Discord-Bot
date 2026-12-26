/**
 * The changes of the tables since version 17, in order: a new one goes at the end,
 * and an old one is never edited. The steps before are in Store.ts.
 */
export const STEPS: { version: number; sql: string }[] = [
  {
    // Version 18: the channel each guild gets its weekly summary in,
    // and the Monday of the last one, so a restart never sends it twice
    version: 18,
    sql: `
      CREATE TABLE IF NOT EXISTS weekly_summary (
        guild_id TEXT PRIMARY KEY REFERENCES guild(id) ON DELETE CASCADE,
        channel_id TEXT NOT NULL,
        week TEXT NOT NULL
      );
    `,
  },
  {
    // Version 19: when each player died in a world of a guild, kept like the play sessions
    version: 19,
    sql: `
      CREATE TABLE IF NOT EXISTS player_death (
        id INTEGER PRIMARY KEY,
        guild_id TEXT NOT NULL,
        folder TEXT NOT NULL,
        player TEXT NOT NULL,
        time INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS player_death_guild ON player_death (guild_id, time);
    `,
  },
  {
    // Version 20: the songs played in each guild, and who asked for them
    version: 20,
    sql: `
      CREATE TABLE IF NOT EXISTS song_play (
        id INTEGER PRIMARY KEY,
        guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
        url TEXT NOT NULL,
        title TEXT NOT NULL,
        length INTEGER,
        user_id TEXT,
        time INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS song_play_guild ON song_play (guild_id, time);
    `,
  },
  {
    // Version 21: when people want to play Minecraft, and who comes
    version: 21,
    sql: `
      CREATE TABLE IF NOT EXISTS game_plan (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
        channel_id TEXT NOT NULL,
        author_id TEXT NOT NULL,
        world TEXT NOT NULL,
        time INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS game_plan_player (
        plan_id INTEGER NOT NULL REFERENCES game_plan(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        PRIMARY KEY (plan_id, user_id)
      );
    `,
  },
  {
    // Version 22: the guilds whose music goes on after the queue, with a playlist or all if empty
    version: 22,
    sql: `
      CREATE TABLE IF NOT EXISTS autoplay (
        guild_id TEXT PRIMARY KEY REFERENCES guild(id) ON DELETE CASCADE,
        playlist TEXT NOT NULL
      );
    `,
  },
  {
    // Version 23: the Minecraft player of each user, once approved, or only asked for
    version: 23,
    sql: `
      CREATE TABLE IF NOT EXISTS minecraft_link (
        guild_id TEXT NOT NULL REFERENCES guild(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        player TEXT NOT NULL,
        approved INTEGER NOT NULL,
        PRIMARY KEY (guild_id, user_id, approved)
      );
    `,
  },
  {
    // Version 24: the guilds voting to skip a song
    version: 24,
    sql: `
      CREATE TABLE IF NOT EXISTS vote_skip (guild_id TEXT PRIMARY KEY REFERENCES guild(id) ON DELETE CASCADE);
    `,
  },
];
