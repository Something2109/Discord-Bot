import type { SavedQueue } from "../music/MusicManager";
import { SqliteStore } from "./Store";

/**
 * The music of each guild, kept to go on after the bot restarts.
 */
class SavedQueues {
  constructor(private readonly store: SqliteStore) {}

  all(): Map<string, SavedQueue> {
    const rows = this.store.db.prepare("SELECT guild_id, state, position FROM saved_queue").all();
    return new Map(
      rows.map((row) => [
        row.guild_id as string,
        { ...JSON.parse(row.state as string), position: row.position as number },
      ])
    );
  }

  save(guildId: string, { position, ...state }: SavedQueue): void {
    this.store.db
      .prepare(
        `INSERT INTO saved_queue (guild_id, state, position) VALUES (?, ?, ?)
         ON CONFLICT (guild_id) DO UPDATE SET state = excluded.state, position = excluded.position`
      )
      .run(guildId, JSON.stringify(state), position);
  }

  /** Only how far the song is: the songs are not written again. */
  move(guildId: string, position: number): void {
    this.store.db.prepare("UPDATE saved_queue SET position = ? WHERE guild_id = ?").run(position, guildId);
  }

  delete(guildId: string): void {
    this.store.db.prepare("DELETE FROM saved_queue WHERE guild_id = ?").run(guildId);
  }
}

export { SavedQueues };
