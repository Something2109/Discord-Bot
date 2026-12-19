import {
  WorldRecord,
  WorldRepository,
} from "../mc-server/world/WorldRepository";
import { SqliteStore } from "./Store";

type InfoRow = { folder: string; name: string; description: string };

/**
 * Saves the world information in the world_info and world_access tables.
 */
class SqliteWorldRepository implements WorldRepository {
  constructor(private readonly store: SqliteStore) {}

  private get db() {
    return this.store.db;
  }

  private guildsOf(folder: string): string[] {
    return this.db
      .prepare(
        "SELECT guild_id FROM world_access WHERE folder = ? ORDER BY guild_id"
      )
      .all(folder)
      .map((row) => row.guild_id as string);
  }

  all(): WorldRecord[] {
    const rows = this.db
      .prepare("SELECT folder, name, description FROM world_info ORDER BY folder")
      .all() as InfoRow[];
    return rows.map((row) => ({ ...row, guilds: this.guildsOf(row.folder) }));
  }

  get(folder: string): WorldRecord | undefined {
    const row = this.db
      .prepare("SELECT folder, name, description FROM world_info WHERE folder = ?")
      .get(folder) as InfoRow | undefined;
    return row && { ...row, guilds: this.guildsOf(row.folder) };
  }

  save({ folder, name, description }: Omit<WorldRecord, "guilds">) {
    this.db
      .prepare(
        `INSERT INTO world_info (folder, name, description) VALUES (?, ?, ?)
         ON CONFLICT (folder) DO UPDATE
           SET name = excluded.name, description = excluded.description`
      )
      .run(folder, name, description);
  }

  remove(folder: string) {
    this.db.prepare("DELETE FROM world_info WHERE folder = ?").run(folder);
  }

  move(folder: string, newFolder: string) {
    // world_access follows with ON UPDATE CASCADE
    const { changes } = this.db
      .prepare("UPDATE world_info SET folder = ? WHERE folder = ?")
      .run(newFolder, folder);
    return changes > 0;
  }

  allow(guildId: string, folder: string) {
    const { changes } = this.db
      .prepare(
        "INSERT OR IGNORE INTO world_access (guild_id, folder) VALUES (?, ?)"
      )
      .run(guildId, folder);
    return changes > 0;
  }

  deny(guildId: string, folder: string) {
    const { changes } = this.db
      .prepare("DELETE FROM world_access WHERE guild_id = ? AND folder = ?")
      .run(guildId, folder);
    return changes > 0;
  }
}

export { SqliteWorldRepository };
