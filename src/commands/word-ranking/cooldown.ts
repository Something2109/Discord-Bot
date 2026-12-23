import { defineCommand } from "../../utils/command/Command";
import { noGuildData, wordRules } from "./_group";

const LONGEST = 86400;

export default defineCommand<{ seconds?: number }>({
  name: "cooldown",
  description: "Count each word of a user only once in some time, staying silent meanwhile",
  options: [{ name: "seconds", description: "0 for no cooldown, empty to see it", type: "integer" }],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const rules = wordRules(context);
    if (!rules) return noGuildData;

    const { seconds } = context.options;
    if (seconds === undefined) {
      return rules.cooldown > 0
        ? `Each word of a user counts once every ${rules.cooldown} seconds.`
        : "There is no cooldown: every time counts.";
    }
    if (seconds < 0 || seconds > LONGEST) return `Give 0 to ${LONGEST} seconds, 0 for no cooldown.`;

    rules.setCooldown(seconds);
    return seconds > 0
      ? `Each word of a user now counts once every ${seconds} seconds, the bot is silent meanwhile.`
      : "Removed the cooldown: every time counts.";
  },
});
