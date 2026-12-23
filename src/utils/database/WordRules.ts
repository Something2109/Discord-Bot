import type { Exemption } from "../web/types";
import type { SqliteStore } from "./Store";

/** Who a cooldown is for: a word, a user or both. */
type CooldownTarget = { word?: string; userId?: string };

type WordCooldown = CooldownTarget & { seconds: number };

/**
 * The cooldowns of a guild, read at once. The bot is silent for the scope of the cooldown found:
 * the whole guild, a word for everyone, every word of a user, or a word of a user.
 */
type Cooldowns = {
  /** The cooldown of a word for a user: of both, else the user, else the word, else the guild. */
  of(word: string, userId: string): { seconds: number; scope: CooldownTarget };
  /** The seconds of a scope, 0 once its cooldown is removed. */
  seconds(scope: CooldownTarget): number;
};

/** How often a word is answered, in percent. */
type WordChance = { word: string; percent: number };

/** How often a word without its own chance is answered, in percent. */
const DEFAULT_CHANCE = 1;

/** Which messages of a guild are counted in its word ranking. */
class WordRules {
  constructor(private readonly store: SqliteStore, private readonly guildId: string) {}

  /** How many seconds the whole guild waits after an answer, and a user before a word counts again; 0 for none. */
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

  /** Read the cooldowns once, for the words of a message. */
  cooldownOf(): Cooldowns {
    const all = this.cooldowns();
    const guild = this.cooldown;
    const find = (word?: string, userId?: string) =>
      all.find((item) => item.word === word && item.userId === userId)?.seconds;
    const rule = (seconds: number | undefined, word?: string, userId?: string) =>
      seconds === undefined
        ? undefined
        : { seconds, scope: { ...(word !== undefined && { word }), ...(userId !== undefined && { userId }) } };
    return {
      of: (word, userId) =>
        rule(find(word, userId), word, userId) ??
        rule(find(undefined, userId), undefined, userId) ??
        rule(find(word), word) ?? { seconds: guild, scope: {} },
      seconds: ({ word, userId }) => (word === undefined && userId === undefined ? guild : find(word, userId) ?? 0),
    };
  }

  /** The words answered only some of the times, by word. */
  chances(): WordChance[] {
    return this.store.db
      .prepare("SELECT word, percent FROM word_reply_chance WHERE guild_id = ? ORDER BY word")
      .all(this.guildId)
      .map((row) => ({ word: row.word as string, percent: row.percent as number }));
  }

  /** @param word A tracked word, as it is saved. 100 answers it every time. */
  setChance(word: string, percent: number) {
    // Kept at 100 too: without a row the word falls back to the default
    this.store.db
      .prepare(
        `INSERT INTO word_reply_chance (guild_id, word, percent) VALUES (?, ?, ?)
         ON CONFLICT (guild_id, word) DO UPDATE SET percent = excluded.percent`
      )
      .run(this.guildId, word, percent);
  }

  /** The percent of the times a message is answered: the highest of its words, DEFAULT_CHANCE by default. */
  chanceOf(said: string[]): number {
    const all = this.chances();
    return Math.max(0, ...said.map((word) => all.find((item) => item.word === word)?.percent ?? DEFAULT_CHANCE));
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

export { WordRules, CooldownTarget, Cooldowns, WordCooldown, WordChance, DEFAULT_CHANCE };
