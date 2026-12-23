import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, showTarget } from "../_group";
import { chanceList } from "./_group";

export default defineCommand({
  name: "list",
  description: "Show the chance of a reply of the server, and the ones of the words and users",
  guild: true,
  run(context) {
    const chances = chanceList(context);
    if (!chances) return noGuildData;

    const lines = [
      `**The server**: ${chances.server}%`,
      ...chances.all().map((item) => `**${showTarget(item)}**: ${item.percent}%`),
    ];
    return {
      title: "Chances of a reply",
      // The closest one applies, then the highest of the words of a message
      description: `${lines.join("\n")}\n\nA user for a word first, then the user, then the word, then the server.`
        .slice(0, 4000),
    };
  },
});
