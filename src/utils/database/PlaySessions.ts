import type { WorldRef } from "../mc-server/world/worldId";
import { SqliteStore } from "./Store";

/** How long a player played, in milliseconds, and when they were last seen. */
type PlayTotal = { player: string; week: number; month: number; all: number; last: number };

/**
 * Each time a player was in a world of a guild. A world given to another guild
 * leaves its times to the guild it was played in.
 */
class PlaySessions {
  constructor(private readonly store: SqliteStore) {}

  /** @returns The id of the session, to extend it. */
  begin({ guildId, folder }: WorldRef, player: string, start: number): number {
    const { lastInsertRowid } = this.store.db
      .prepare("INSERT INTO play_session (guild_id, folder, player, start_time, end_time) VALUES (?, ?, ?, ?, ?)")
      .run(guildId, folder, player, start, start);
    return Number(lastInsertRowid);
  }

  /** The player is still there at this time, or left then. */
  extend(id: number, end: number): void {
    this.store.db.prepare("UPDATE play_session SET end_time = MAX(end_time, ?) WHERE id = ?").run(end, id);
  }

  /**
   * The players of a guild, who played the most first.
   * A session begun before the week or the month counts from its start.
   */
  totals(guildId: string, week: number, month: number): PlayTotal[] {
    return this.store.db
      .prepare(
        `SELECT player,
           SUM(MAX(0, end_time - MAX(start_time, ?))) AS week,
           SUM(MAX(0, end_time - MAX(start_time, ?))) AS month,
           SUM(end_time - start_time) AS total,
           MAX(end_time) AS last
         FROM play_session WHERE guild_id = ?
         GROUP BY player ORDER BY total DESC, player`
      )
      .all(week, month, guildId)
      .map((row) => ({
        player: row.player as string,
        week: row.week as number,
        month: row.month as number,
        all: row.total as number,
        last: row.last as number,
      }));
  }

  /** How long the players of a guild played between two times, who played the most first. */
  between(guildId: string, from: number, to: number): { player: string; time: number }[] {
    return this.store.db
      .prepare(
        `SELECT player, SUM(MIN(end_time, ?) - MAX(start_time, ?)) AS time
         FROM play_session WHERE guild_id = ? AND end_time > ? AND start_time < ?
         GROUP BY player ORDER BY time DESC, player`
      )
      .all(to, from, guildId, from, to)
      .map((row) => ({ player: row.player as string, time: row.time as number }));
  }
}

export { PlaySessions, PlayTotal };
