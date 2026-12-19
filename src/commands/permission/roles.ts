import { defineCommand } from "../../utils/command/Command";
import { CommandRules } from "../../utils/command/Rules";
import { codeOption, describe, rulesFor, showOnDiscord } from "./_group";

export default defineCommand<{ code: string; roles: string }>({
  name: "roles",
  description: "Let only some roles run a command, in place of its usual permission",
  options: [
    codeOption,
    {
      name: "roles",
      description: "The roles, like @DJ @Mod, or everyone for the usual permission",
      required: true,
    },
  ],
  guild: true,
  permission: "Administrator",
  async run(context) {
    const { code } = context.options;
    const rules = rulesFor(code);
    if (typeof rules === "string") return rules;

    const roles = readRoles(context.options.roles, context.client.guilds.cache.get(context.guildId)?.roles.cache);
    if (typeof roles === "string") return roles;

    // Kept only if a wider code says otherwise
    rules.change(context.guildId, code, { roles: null });
    if (roles.length > 0 || CommandRules.find(context.guildId, code).roles) {
      rules.change(context.guildId, code, { roles });
    }
    await showOnDiscord(context.guildId);
    return `${code} is now ${describe(context, code)}`;
  },
});

type RoleCache = Map<string, { id: string; name: string }>;

/**
 * Read the roles from mentions, ids or names, split by commas or spaces.
 * @returns The role ids, none for everyone, or why a role is not found.
 */
function readRoles(text: string, cache: RoleCache = new Map()): string[] | string {
  if (/^@?(everyone|anyone)$/i.test(text.trim())) return [];

  const ids: string[] = [];
  for (const word of text.split(text.includes(",") ? "," : /\s+/)) {
    const name = word.trim().replace(/^<@&(\d+)>$/, "$1").replace(/^@/, "");
    if (!name) continue;
    const role =
      cache.get(name) ??
      [...cache.values()].find((item) => item.name.toLowerCase() === name.toLowerCase());
    if (!role) return `There is no role ${word.trim()} in this server`;
    if (!ids.includes(role.id)) ids.push(role.id);
  }
  return ids.length > 0 ? ids : "Give at least one role, or everyone";
}

export { readRoles };
