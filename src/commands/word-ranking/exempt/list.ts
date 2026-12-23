import { defineCommand } from "../../../utils/command/Command";
import { guildTargets, nameTargets } from "../../../utils/discord/targets";
import { noGuildData, wordRules } from "../_group";
import { showTarget } from "./_group";

export default defineCommand({
  name: "list",
  description: "Show the channels and roles not counted",
  guild: true,
  run(context) {
    const rules = wordRules(context);
    if (!rules) return noGuildData;

    const exempt = nameTargets(rules.exempt(), guildTargets(context.client, context.guildId));
    if (exempt.length === 0) return "Every channel and role is counted.";
    const text = exempt.map((target) => showTarget(target, context)).join("\n");
    return { title: "Not counted", description: text.slice(0, 4000) };
  },
});
