import type { SqliteStore } from "./Store";
import type { CooldownTarget } from "./WordRules";

/** How often a reply is given, in percent, for a word, a user or both. */
type ReplyChance = CooldownTarget & { percent: number };

/** How often the guild is answered until its chance is set, in percent. */
const DEFAULT_CHANCE = 1;

/** The part of the times a banned word is answered, set like the cooldowns. */
class ReplyChances {
  constructor(private readonly store: SqliteStore, private readonly guildId: string) {}

  /** The chance of the guild, for the words and users without their own. */
  get server(): number {
    return this.find("", "") ?? DEFAULT_CHANCE;
  }

  /** Set the chance of the guild, or of a word, a user or both. */
  set(percent: number, { word, userId }: CooldownTarget = {}) {
    this.store.db
      .prepare(
        `INSERT INTO reply_chance (guild_id, word, user_id, percent) VALUES (?, ?, ?, ?)
         ON CONFLICT (guild_id, word, user_id) DO UPDATE SET percent = excluded.percent`
      )
      .run(this.guildId, word ?? "", userId ?? "", percent);
  }

  /** @returns False if there was none. The chance of the guild cannot be removed. */
  remove({ word, userId }: CooldownTarget): boolean {
    if (!word && !userId) return false;
    const { changes } = this.store.db
      .prepare("DELETE FROM reply_chance WHERE guild_id = ? AND word = ? AND user_id = ?")
      .run(this.guildId, word ?? "", userId ?? "");
    return changes > 0;
  }

  /** The chances of the words and users, the words first. */
  all(): ReplyChance[] {
    return this.rows()
      .filter((row) => row.word || row.userId)
      .map((row) => ({ word: row.word || undefined, userId: row.userId || undefined, percent: row.percent }));
  }

  /** The percent of the times a message is answered: the highest of its words, each by the closest chance. */
  of(said: string[], userId: string): number {
    const rows = this.rows();
    const find = (word: string, user: string) =>
      rows.find((row) => row.word === word && row.userId === user)?.percent;
    const server = find("", "") ?? DEFAULT_CHANCE;
    const chance = (word: string) => find(word, userId) ?? find("", userId) ?? find(word, "") ?? server;
    return Math.max(0, ...said.map(chance));
  }

  private find(word: string, userId: string) {
    return this.rows().find((row) => row.word === word && row.userId === userId)?.percent;
  }

  private rows() {
    return this.store.db
      .prepare(
        `SELECT word, user_id, percent FROM reply_chance WHERE guild_id = ?
         ORDER BY word = '', word, user_id != '', rowid`
      )
      .all(this.guildId)
      .map((row) => ({ word: row.word as string, userId: row.user_id as string, percent: row.percent as number }));
  }
}

export { ReplyChances, ReplyChance, DEFAULT_CHANCE };
