import type { Exemption } from "../web/types";
import type { SqliteStore } from "./Store";

/** Who a cooldown is for: a word, a user or both. */
type CooldownTarget = { word?: string; userId?: string };

type WordCooldown = CooldownTarget & { seconds: number };

/** Which messages of a guild are counted in its word ranking. */
class WordRules {
  constructor(private readonly store: SqliteStore, private readonly guildId: string) {}

  /** How many seconds a user waits before the same word counts again, 0 for none. */
  get cooldown(): number {
    const row = this.store.db.prepare("SELECT cooldown FROM word_rule WHERE guild_id = ?").get(this.guildId);
    return (row?.cooldown as number | undefined) ?? 0;
  }

  /** Set the cooldown of the guild, or of a word, a user or both. */
  setCooldown(seconds: number, { word, userId }: CooldownTarget = {}) {
    if (word === undefined && userId === undefined) {
      this.store.db
        .prepare(
          `INSERT INTO word_rule (guild_id, cooldown) VALUES (?, ?)
           ON CONFLICT (guild_id) DO UPDATE SET cooldown = excluded.cooldown`
        )
        .run(this.guildId, seconds);
      return;
    }
    this.store.db
      .prepare(
        `INSERT INTO word_cooldown (guild_id, word, user_id, seconds) VALUES (?, ?, ?, ?)
         ON CONFLICT (guild_id, word, user_id) DO UPDATE SET seconds = excluded.seconds`
      )
      .run(this.guildId, word ?? "", userId ?? "", seconds);
  }

  /** @returns False if there was none. The cooldown of the guild cannot be removed. */
  removeCooldown({ word, userId }: CooldownTarget): boolean {
    const { changes } = this.store.db
      .prepare("DELETE FROM word_cooldown WHERE guild_id = ? AND word = ? AND user_id = ?")
      .run(this.guildId, word ?? "", userId ?? "");
    return changes > 0;
  }

  /** The cooldowns of the words and users, the words first. */
  cooldowns(): WordCooldown[] {
    return this.store.db
      .prepare(
        `SELECT word, user_id, seconds FROM word_cooldown WHERE guild_id = ?
         ORDER BY word = '', word, user_id != '', rowid`
      )
      .all(this.guildId)
      .map((row) => ({
        word: (row.word as string) || undefined,
        userId: (row.user_id as string) || undefined,
        seconds: row.seconds as number,
      }));
  }

  /**
   * Read the cooldowns once, for the words of a message.
   * @returns The seconds of a word for a user: of both, else the word, else the user, else the guild.
   */
  cooldownOf(): (word: string, userId: string) => number {
    const all = this.cooldowns();
    const guild = this.cooldown;
    const find = (word?: string, userId?: string) =>
      all.find((item) => item.word === word && item.userId === userId)?.seconds;
    return (word, userId) => find(word, userId) ?? find(word) ?? find(undefined, userId) ?? guild;
  }

  /** The channels and roles left out, in the order they were added. */
  exempt(): Exemption[] {
    return this.store.db
      .prepare("SELECT kind, target_id FROM word_exempt WHERE guild_id = ? ORDER BY rowid")
      .all(this.guildId)
      .map((row) => ({ kind: row.kind as Exemption["kind"], id: row.target_id as string }));
  }

  isExempt(channelIds: string[], roleIds: string[]): boolean {
    return this.exempt().some(({ kind, id }) => (kind === "channel" ? channelIds : roleIds).includes(id));
  }

  /** @returns False if it already is. */
  addExempt({ kind, id }: Exemption): boolean {
    const { changes } = this.store.db
      .prepare("INSERT OR IGNORE INTO word_exempt (guild_id, kind, target_id) VALUES (?, ?, ?)")
      .run(this.guildId, kind, id);
    return changes > 0;
  }

  /** @returns False if it was not. */
  removeExempt({ kind, id }: Exemption): boolean {
    const { changes } = this.store.db
      .prepare("DELETE FROM word_exempt WHERE guild_id = ? AND kind = ? AND target_id = ?")
      .run(this.guildId, kind, id);
    return changes > 0;
  }
}

export { WordRules, CooldownTarget, WordCooldown };
