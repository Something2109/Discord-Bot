import { SqliteStore } from "./Store";

/** A Discord user of a guild, and their player in Minecraft. */
type MinecraftLink = { userId: string; player: string };

/**
 * Which player of Minecraft each user is, once Manage Server agrees: anyone can type any name.
 * A user has at most one link and one request in a guild, and a player one user.
 */
class MinecraftLinks {
  constructor(private readonly store: SqliteStore) {}

  /** The links of a guild, or the requests still waiting. */
  list(guildId: string, approved = true): MinecraftLink[] {
    return this.store.db
      .prepare(
        `SELECT user_id, player FROM minecraft_link
         WHERE guild_id = ? AND approved = ? ORDER BY player COLLATE NOCASE`
      )
      .all(guildId, Number(approved))
      .map((row) => ({ userId: row.user_id as string, player: row.player as string }));
  }

  playerOf(guildId: string, userId: string): string | undefined {
    return this.list(guildId).find((link) => link.userId === userId)?.player;
  }

  /** The user of a player, whatever the case of the name. */
  userOf(guildId: string, player: string): string | undefined {
    return this.list(guildId).find((link) => link.player.toLowerCase() === player.toLowerCase())?.userId;
  }

  /** True if the user still asks for this player: they may have asked for another one since. */
  isAsked(guildId: string, { userId, player }: MinecraftLink): boolean {
    return this.list(guildId, false).some((link) => link.userId === userId && link.player === player);
  }

  /** Ask for a player, instead of the one the user asked for before. */
  ask(guildId: string, link: MinecraftLink): void {
    this.save(guildId, link, 0);
  }

  /** Link the user to the player they asked for, instead of the one they had. */
  approve(guildId: string, link: MinecraftLink): void {
    this.store.db.exec("BEGIN");
    try {
      this.save(guildId, link, 1);
      this.refuse(guildId, link.userId);
      this.store.db.exec("COMMIT");
    } catch (error) {
      this.store.db.exec("ROLLBACK");
      throw error;
    }
  }

  refuse(guildId: string, userId: string): void {
    this.delete(guildId, userId, 0);
  }

  /** @returns False if the user had no link. */
  remove(guildId: string, userId: string): boolean {
    return this.delete(guildId, userId, 1);
  }

  private save(guildId: string, { userId, player }: MinecraftLink, approved: number) {
    this.store.db
      .prepare(
        `INSERT INTO minecraft_link (guild_id, user_id, player, approved) VALUES (?, ?, ?, ?)
         ON CONFLICT (guild_id, user_id, approved) DO UPDATE SET player = excluded.player`
      )
      .run(guildId, userId, player, approved);
  }

  private delete(guildId: string, userId: string, approved: number): boolean {
    const { changes } = this.store.db
      .prepare("DELETE FROM minecraft_link WHERE guild_id = ? AND user_id = ? AND approved = ?")
      .run(guildId, userId, approved);
    return changes > 0;
  }
}

export { MinecraftLink, MinecraftLinks };
