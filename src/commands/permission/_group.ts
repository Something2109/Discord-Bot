import {
  AutocompleteQuery,
  Choice,
  Context,
  defineGroup,
} from "../../utils/command/Command";
import { CommandRegistry } from "../../utils/command/Registry";
import { CommandRules } from "../../utils/command/Rules";

export default defineGroup({
  description: "Turn the commands on or off, or limit them to roles, in this server",
  title: "Permissions",
});

/** Every code a rule can be set for: "*", "music.*", "music.skip"... */
export function allCodes(): string[] {
  return CommandRegistry.codes().filter((code) => !CommandRules.isProtected(code));
}

export function suggestCodes({ typed }: AutocompleteQuery): Choice[] {
  return allCodes()
    .filter((code) => code.includes(typed.toLowerCase()))
    .map((code) => ({ name: code, value: code }));
}

export const codeOption = {
  name: "code",
  description: "The command, like music.skip, a whole group like music.* or every command: *",
  required: true,
  autocomplete: suggestCodes,
};

/**
 * The rule store, or why the rule of the code cannot be changed.
 */
export function rulesFor(code: string) {
  if (CommandRules.isProtected(code)) return "The permission commands cannot be changed";
  if (!allCodes().includes(code)) return `There is no command ${code}, see permission list`;
  return CommandRules.store ?? "The rules cannot be saved now";
}

/** The roles as mentions on Discord, by name elsewhere. */
export function showRoles(context: Context, roles: string[], guildId = context.guildId) {
  const guild = context.client.guilds.cache.get(guildId ?? "");
  return roles
    .map((id) =>
      context.source === "discord" ? `<@&${id}>` : `@${guild?.roles.cache.get(id)?.name ?? id}`
    )
    .join(", ");
}

/** What applies to the code now, in words. */
export function describe(context: Context & { guildId: string }, code: string) {
  const rule = CommandRules.find(context.guildId, code);
  if (!rule.enabled) return "off";
  return rule.roles ? `on for ${showRoles(context, rule.roles)}` : "on";
}

/** Send the commands again, so Discord shows the change. */
export async function showOnDiscord(guildId: string) {
  await CommandRegistry.updateCommands(guildId);
}
