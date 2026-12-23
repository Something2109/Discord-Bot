import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, wordRules } from "../_group";
import { readTarget, showTarget, targetOptions } from "./_group";

export default defineCommand<{ word?: string; user?: string }>({
  name: "remove",
  description: "Remove the cooldown of a word, a user or both, back to the one of the server",
  options: targetOptions,
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const rules = wordRules(context);
    if (!rules) return noGuildData;

    const target = readTarget(context);
    if (typeof target === "string") return target;
    if (!target.word && !target.userId) {
      return "Give a word, a user or both. The cooldown of the server is changed with set, 0 for none.";
    }

    const who = showTarget(target);
    return rules.removeCooldown(target)
      ? `Removed the cooldown of ${who}, the one of the server applies.`
      : `There is no cooldown of ${who}.`;
  },
});
