import type { Exemption } from "../web/types";
import type { SqliteStore } from "./Store";

/** Which messages of a guild are counted in its word ranking. */
class WordRules {
  constructor(private readonly store: SqliteStore, private readonly guildId: string) {}

  /** How many seconds a user waits before the same word counts again, 0 for none. */
  get cooldown(): number {
    const row = this.store.db.prepare("SELECT cooldown FROM word_rule WHERE guild_id = ?").get(this.guildId);
    return (row?.cooldown as number | undefined) ?? 0;
  }

  setCooldown(seconds: number) {
    this.store.db
      .prepare(
        `INSERT INTO word_rule (guild_id, cooldown) VALUES (?, ?)
         ON CONFLICT (guild_id) DO UPDATE SET cooldown = excluded.cooldown`
      )
      .run(this.guildId, seconds);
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

export { WordRules };
