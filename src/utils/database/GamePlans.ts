import { SqliteStore } from "./Store";

/** When people of a guild want to play. */
type GamePlan = {
  id: number;
  guildId: string;
  /** Where the players are called. */
  channelId: string;
  authorId: string;
  /** The id of the world, empty for the last one played. */
  world: string;
  time: number;
  players: string[];
};

/** Discord pings at most 100 users in a message, and 80 fit its length. */
const MAX_PLAYERS = 80;

class GamePlans {
  constructor(private readonly store: SqliteStore) {}

  /** @returns The plan, which its author joins. */
  add({ guildId, channelId, authorId, world, time }: Omit<GamePlan, "id" | "players">): GamePlan {
    const { lastInsertRowid } = this.store.db
      .prepare("INSERT INTO game_plan (guild_id, channel_id, author_id, world, time) VALUES (?, ?, ?, ?, ?)")
      .run(guildId, channelId, authorId, world, time);
    const id = Number(lastInsertRowid);
    this.join(id, authorId);
    return this.get(guildId, id)!;
  }

  /** A plan of the guild, undefined if it is over or of another one. */
  get(guildId: string, id: number): GamePlan | undefined {
    return this.list(guildId).find((plan) => plan.id === id);
  }

  /** The plans of a guild, the next one first. */
  list(guildId: string): GamePlan[] {
    return this.read("guild_id = ?", guildId);
  }

  /** The plans whose time came, of every guild. */
  due(now: number): GamePlan[] {
    return this.read("time <= ?", now);
  }

  /** @returns False if there is no more place. */
  join(id: number, userId: string): boolean {
    const players = this.players(id);
    if (players.includes(userId)) return true;
    if (players.length >= MAX_PLAYERS) return false;
    this.store.db.prepare("INSERT INTO game_plan_player (plan_id, user_id) VALUES (?, ?)").run(id, userId);
    return true;
  }

  leave(id: number, userId: string): void {
    this.store.db.prepare("DELETE FROM game_plan_player WHERE plan_id = ? AND user_id = ?").run(id, userId);
  }

  remove(id: number): void {
    this.store.db.prepare("DELETE FROM game_plan WHERE id = ?").run(id);
  }

  private players(id: number): string[] {
    return this.store.db
      .prepare("SELECT user_id FROM game_plan_player WHERE plan_id = ? ORDER BY rowid")
      .all(id)
      .map((row) => row.user_id as string);
  }

  private read(condition: string, value: string | number): GamePlan[] {
    return this.store.db
      .prepare(
        `SELECT id, guild_id, channel_id, author_id, world, time FROM game_plan
         WHERE ${condition} ORDER BY time, id`
      )
      .all(value)
      .map((row) => ({
        id: row.id as number,
        guildId: row.guild_id as string,
        channelId: row.channel_id as string,
        authorId: row.author_id as string,
        world: row.world as string,
        time: row.time as number,
        players: this.players(row.id as number),
      }));
  }
}

export { GamePlan, GamePlans, MAX_PLAYERS };
