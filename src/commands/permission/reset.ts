import { defineCommand } from "../../utils/command/Command";
import { codeOption, describe, rulesFor, showOnDiscord } from "./_group";

export default defineCommand<{ code: string }>({
  name: "reset",
  description: "Remove the rule of a command, so it follows the wider code",
  options: [codeOption],
  guild: true,
  permission: "Administrator",
  async run(context) {
    const { code } = context.options;
    const rules = rulesFor(code);
    if (typeof rules === "string") return rules;

    rules.delete(context.guildId, code);
    await showOnDiscord(context.guildId);
    return `${code} is now ${describe(context, code)}`;
  },
});
