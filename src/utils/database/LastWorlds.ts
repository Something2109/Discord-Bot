import { SqliteStore } from "./Store";

/**
 * The world last run by the bot ("") and by each guild, kept after the bot leaves a guild.
 */
class SqliteLastWorlds {
  constructor(private readonly store: SqliteStore) {}

  get(guildId: string): string | undefined {
    const row = this.store.db.prepare("SELECT world FROM last_world WHERE guild_id = ?").get(guildId);
    return (row as { world: string } | undefined)?.world;
  }

  set(guildId: string, world: string): void {
    this.store.db
      .prepare(
        `INSERT INTO last_world (guild_id, world) VALUES (?, ?)
         ON CONFLICT (guild_id) DO UPDATE SET world = excluded.world`
      )
      .run(guildId, world);
  }
}

export { SqliteLastWorlds };
