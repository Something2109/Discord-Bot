import { defineCommand } from "../../utils/command/Command";
import { CommandRules } from "../../utils/command/Rules";
import { codeOption, describe, rulesFor, showOnDiscord } from "./_group";

export default defineCommand<{ code: string }>({
  name: "enable",
  description: "Turn a command on in this server",
  options: [codeOption],
  guild: true,
  permission: "Administrator",
  async run(context) {
    const { code } = context.options;
    const rules = rulesFor(code);
    if (typeof rules === "string") return rules;

    // Kept only if a wider code says otherwise
    rules.change(context.guildId, code, { enabled: null });
    if (CommandRules.find(context.guildId, code).enabled !== true) {
      rules.change(context.guildId, code, { enabled: true });
    }
    await showOnDiscord(context.guildId);
    return `${code} is now ${describe(context, code)}`;
  },
});
