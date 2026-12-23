import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, wordRules } from "../_group";
import { showTarget } from "./_group";

const showSeconds = (seconds: number) => (seconds > 0 ? `${seconds} seconds` : "none");

export default defineCommand({
  name: "list",
  description: "Show the cooldown of the server and the ones of the words and users",
  guild: true,
  run(context) {
    const rules = wordRules(context);
    if (!rules) return noGuildData;

    const lines = [
      `**The server**: ${showSeconds(rules.cooldown)}`,
      ...rules.cooldowns().map((item) => `**${showTarget(item)}**: ${showSeconds(item.seconds)}`),
    ];
    return {
      title: "Cooldowns",
      // The closest one applies
      description: `${lines.join("\n")}\n\nA user for a word first, then the user, then the word, then the server.`
        .slice(0, 4000),
    };
  },
});
