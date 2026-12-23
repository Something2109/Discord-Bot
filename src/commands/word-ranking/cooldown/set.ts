import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, wordRules } from "../_group";
import { LONGEST, readTarget, showTarget, targetOptions } from "./_group";

export default defineCommand<{ seconds: number; word?: string; user?: string }>({
  name: "set",
  description: "Set the cooldown of the server, or only of a word, a user or both",
  options: [
    { name: "seconds", description: "0 for no cooldown", type: "integer", required: true },
    ...targetOptions,
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const rules = wordRules(context);
    if (!rules) return noGuildData;

    const { seconds } = context.options;
    if (seconds < 0 || seconds > LONGEST) return `Give 0 to ${LONGEST} seconds, 0 for no cooldown.`;
    const target = readTarget(context);
    if (typeof target === "string") return target;

    rules.setCooldown(seconds, target);
    const who = showTarget(target);
    return seconds > 0
      ? `The cooldown of ${who} is now ${seconds} seconds, the bot is silent meanwhile.`
      : `Removed the cooldown of ${who}: every time counts.`;
  },
});
