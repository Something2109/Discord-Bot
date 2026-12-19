import { defineCommand } from "../../utils/command/Command";
import { CommandRules } from "../../utils/command/Rules";
import { allCodes, describe } from "./_group";

export default defineCommand({
  name: "list",
  description: "Show the commands and what this server allows",
  guild: true,
  permission: "Administrator",
  run(context) {
    const set = new Set(CommandRules.store?.list(context.guildId).map((rule) => rule.code));
    const lines = allCodes().map(
      (code) => `${code}: ${describe(context, code)}${set.has(code) ? " (set)" : ""}`
    );
    return { description: [...lines, "", "(set): a rule of this server, the others follow the wider code"].join("\n") };
  },
});
