import { CommandRule, RuleStore } from "../command/Rules";
import { SqliteStore } from "./Store";

type Row = { code: string; enabled: number | null; roles: string | null };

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
      const old = db.prepare("SELECT code, enabled, roles FROM command_rule WHERE guild_id = ? AND code = ?").get(guildId, code);
      const merged = { ...(old ? rule(old as Row) : { code }), ...change };
      if (merged.enabled == null && merged.roles == null) return this.delete(guildId, code);
      db.prepare(
        "INSERT INTO command_rule (guild_id, code, enabled, roles) VALUES (?, ?, ?, ?) ON CONFLICT (guild_id, code) DO UPDATE SET enabled = excluded.enabled, roles = excluded.roles"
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
  };
}

export { sqliteRules };
