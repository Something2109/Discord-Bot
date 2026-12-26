import type { WorldRef } from "../mc-server/world/worldId";
import type { Period } from "../web/types";
import { SqliteStore } from "./Store";

/**
 * Each time a player died in a world of a guild. A world given to another guild
 * leaves its deaths to the guild it was played in.
 */
class PlayerDeaths {
  constructor(private readonly store: SqliteStore) {}

  add({ guildId, folder }: WorldRef, player: string, time: number): void {
    this.store.db
      .prepare("INSERT INTO player_death (guild_id, folder, player, time) VALUES (?, ?, ?, ?)")
      .run(guildId, folder, player, time);
  }

  /** The deaths of each player of a guild, since the start of the week, of the month and of all time. */
  totals(guildId: string, week: number, month: number): Map<string, Record<Period, number>> {
    const rows = this.store.db
      .prepare(
        `SELECT player, SUM(time >= ?) AS week, SUM(time >= ?) AS month, COUNT(*) AS total
         FROM player_death WHERE guild_id = ? GROUP BY player`
      )
      .all(week, month, guildId);
    return new Map(
      rows.map((row) => [
        row.player as string,
        { week: row.week as number, month: row.month as number, all: row.total as number },
      ])
    );
  }

  /** Who died the most between two times, the second one not included. */
  between(guildId: string, from: number, to: number): { player: string; count: number }[] {
    return this.store.db
      .prepare(
        `SELECT player, COUNT(*) AS total FROM player_death
         WHERE guild_id = ? AND time >= ? AND time < ?
         GROUP BY player ORDER BY total DESC, player`
      )
      .all(guildId, from, to)
      .map((row) => ({ player: row.player as string, count: row.total as number }));
  }
}

export { PlayerDeaths };
