import { CommandRule, RuleStore } from "../command/Rules";
import { SqliteStore } from "./Store";

type Row = { guild_id?: string; code: string; enabled: number | null; roles: string | null };

function rule(row: Row): CommandRule {
  return {
    code: row.code,
    enabled: row.enabled === null ? undefined : row.enabled === 1,
    roles: row.roles === null ? undefined : (JSON.parse(row.roles) as string[]),
  };
}

/**
 * The command rules of the guilds, in the command_rule table.
 */
function sqliteRules({ db }: SqliteStore): RuleStore {
  return {
    list(guildId) {
      const rows = db.prepare("SELECT code, enabled, roles FROM command_rule WHERE guild_id = ?").all(guildId);
      return (rows as Row[]).map(rule);
    },
    change(guildId, code, change) {
      const old = db
        .prepare("SELECT code, enabled, roles FROM command_rule WHERE guild_id = ? AND code = ?")
        .get(guildId, code);
      const merged = { ...(old ? rule(old as Row) : { code }), ...change };
      if (merged.enabled == null && merged.roles == null) return this.delete(guildId, code);
      db.prepare(
        "INSERT INTO command_rule (guild_id, code, enabled, roles) VALUES (?, ?, ?, ?) " +
          "ON CONFLICT (guild_id, code) DO UPDATE SET enabled = excluded.enabled, roles = excluded.roles"
      ).run(
        guildId,
        code,
        merged.enabled == null ? null : Number(merged.enabled),
        merged.roles == null ? null : JSON.stringify(merged.roles)
      );
    },
    delete(guildId, code) {
      db.prepare("DELETE FROM command_rule WHERE guild_id = ? AND code = ?").run(guildId, code);
    },
    byCode(code) {
      const rows = db
        .prepare("SELECT guild_id, code, enabled, roles FROM command_rule WHERE code = ? ORDER BY guild_id")
        .all(code);
      return (rows as Row[]).map((row) => ({ guildId: row.guild_id!, ...rule(row) }));
    },
    removeExcept(codes) {
      const kept = JSON.stringify(codes);
      const removed = db
        .prepare("SELECT guild_id, code FROM command_rule WHERE code NOT IN (SELECT value FROM json_each(?))")
        .all(kept) as { guild_id: string; code: string }[];
      db.prepare("DELETE FROM command_rule WHERE code NOT IN (SELECT value FROM json_each(?))").run(kept);
      return removed.map((row) => ({ guildId: row.guild_id, code: row.code }));
    },
  };
}

export { sqliteRules };
