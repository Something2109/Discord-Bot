import { defineCommand } from "../../utils/command/Command";
import { CommandRules } from "../../utils/command/Rules";
import { codeOption, describe, rulesFor, showOnDiscord } from "./_group";

export default defineCommand<{ code: string }>({
  name: "disable",
  description: "Turn a command off in this server, it is hidden from Discord",
  options: [codeOption],
  guild: true,
  permission: "Administrator",
  async run(context) {
    const { code } = context.options;
    const rules = rulesFor(code);
    if (typeof rules === "string") return rules;

    // Kept only if a wider code says otherwise
    rules.change(context.guildId, code, { enabled: null });
    if (CommandRules.find(context.guildId, code).enabled !== false) {
      rules.change(context.guildId, code, { enabled: false });
    }
    await showOnDiscord(context.guildId);
    return `${code} is now ${describe(context, code)}`;
  },
});
