/**
 * A rule of a guild for a command code: "music.skip", "music.*" or "*".
 * A field left undefined is taken from the wider code.
 */
interface CommandRule {
  code: string;
  enabled?: boolean;
  /** Only these roles can run it, anyone if empty. */
  roles?: string[];
}

/** A change of a rule: null takes the field back from the wider code. */
type RuleChange = { enabled?: boolean | null; roles?: string[] | null };

interface RuleStore {
  list(guildId: string): CommandRule[];
  change(guildId: string, code: string, change: RuleChange): void;
  delete(guildId: string, code: string): void;
  /** The rules of every guild for the code. */
  byCode(code: string): (CommandRule & { guildId: string })[];
  /**
   * Remove the rules of the codes not given, like a deleted command.
   * @returns The rules removed.
   */
  removeExcept(codes: string[]): { guildId: string; code: string }[];
}

/** The group managing the rules, never turned off so nobody is locked out. */
const PROTECTED = "permission";

/**
 * The rules each guild sets for the commands, on top of the permission
 * written in the code of the commands.
 */
class CommandRules {
  /** Set once the database is open, no rules before. */
  static store?: RuleStore;

  /** The codes a rule can be set for, from the widest to the given one. */
  static codes(code: string) {
    const parts = code.split(".");
    const groups = parts.slice(1).map((_, i) => `${parts.slice(0, i + 1).join(".")}.*`);
    return ["*", ...groups.filter((group) => group !== code), code];
  }

  static isProtected(code: string) {
    return code.split(".")[0] === PROTECTED;
  }

  /**
   * What applies to the command in the guild, the closest rule winning.
   * @param rules The rules of the guild, read from the store by default.
   */
  static find(guildId: string | undefined, code: string, rules?: CommandRule[]) {
    let enabled = true;
    let roles: string[] | undefined;
    if (!guildId || this.isProtected(code)) return { enabled, roles };

    rules ??= this.store?.list(guildId) ?? [];
    for (const wider of this.codes(code)) {
      const rule = rules.find((item) => item.code === wider);
      if (rule?.enabled !== undefined) enabled = rule.enabled;
      if (rule?.roles !== undefined) roles = rule.roles;
    }
    return { enabled, roles: roles?.length ? roles : undefined };
  }
}

export { CommandRule, CommandRules, RuleChange, RuleStore };
