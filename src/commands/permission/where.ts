import { defineCommand } from "../../utils/command/Command";
import { CommandRules } from "../../utils/command/Rules";
import { codeOption, showRoles } from "./_group";

export default defineCommand<{ code: string }>({
  name: "where",
  description: "Show the servers that set a rule for a command",
  options: [codeOption],
  // It shows every server, so only for the owner of the bot
  surfaces: ["cli", "web"],
  run(context) {
    const { code } = context.options;
    const rules = CommandRules.store?.byCode(code) ?? [];
    if (rules.length === 0) return `No server sets a rule for ${code}`;

    const lines = rules.map((rule) => {
      const name = context.client.guilds.cache.get(rule.guildId)?.name ?? rule.guildId;
      const parts = [
        rule.enabled === undefined ? "" : rule.enabled ? "on" : "off",
        rule.roles === undefined
          ? ""
          : rule.roles.length
            ? `roles ${showRoles(context, rule.roles, rule.guildId)}`
            : "usual permission",
      ];
      return `${name}: ${parts.filter(Boolean).join(", ")}`;
    });
    return { description: [`The rules for ${code}:`, ...lines].join("\n") };
  },
});
