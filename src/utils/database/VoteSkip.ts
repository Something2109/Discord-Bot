import { SqliteStore } from "./Store";

/**
 * The guilds whose listeners vote to skip a song.
 */
class VoteSkip {
  constructor(private readonly store: SqliteStore) {}

  isOn(guildId: string): boolean {
    return this.store.db.prepare("SELECT 1 FROM vote_skip WHERE guild_id = ?").get(guildId) !== undefined;
  }

  turn(guildId: string, on: boolean): void {
    const change = on
      ? "INSERT OR IGNORE INTO vote_skip (guild_id) VALUES (?)"
      : "DELETE FROM vote_skip WHERE guild_id = ?";
    this.store.db.prepare(change).run(guildId);
  }
}

export { VoteSkip };
