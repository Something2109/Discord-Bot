import { SqliteStore } from "./Store";

export type LegacyWorld = { folder: string; name: string; description: string; guilds: string[] };

type InfoRow = Omit<LegacyWorld, "guilds">;

/**
 * Reads the worlds saved in the old world_info and world_access tables, kept for moving them to the guild folders.
 */
class LegacyWorlds {
  constructor(private readonly store: SqliteStore) {}

  private get db() {
    return this.store.db;
  }

  private guildsOf(folder: string): string[] {
    return this.db
      .prepare("SELECT guild_id FROM world_access WHERE folder = ? ORDER BY guild_id")
      .all(folder)
      .map((row) => row.guild_id as string);
  }

  all(): LegacyWorld[] {
    const rows = this.db
      .prepare("SELECT folder, name, description FROM world_info ORDER BY folder")
      .all() as InfoRow[];
    return rows.map((row) => ({ ...row, guilds: this.guildsOf(row.folder) }));
  }
}

export { LegacyWorlds };
