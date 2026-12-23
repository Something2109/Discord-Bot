import { defineCommand } from "../../../utils/command/Command";
import { findTarget, guildTargets } from "../../../utils/discord/targets";
import { noGuildData, wordRules } from "../_group";
import { showTarget, suggestTargets } from "./_group";

export default defineCommand<{ target: string }>({
  name: "add",
  description: "Stop counting a channel, with its threads, or a role",
  options: [
    {
      name: "target",
      description: "The channel or role, like #bot or @Mod",
      required: true,
      autocomplete: (query) => suggestTargets(guildTargets(query.client, query.guildId), query),
    },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const rules = wordRules(context);
    if (!rules) return noGuildData;

    const target = findTarget(context.options.target, guildTargets(context.client, context.guildId));
    if (typeof target === "string") return target;

    const shown = showTarget(target, context);
    return rules.addExempt(target)
      ? `${shown} is now exempt: its messages are not counted nor answered.`
      : `${shown} is already exempt.`;
  },
});
