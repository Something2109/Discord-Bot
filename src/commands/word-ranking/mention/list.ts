import { userMention } from "discord.js";
import { defineCommand } from "../../../utils/command/Command";
import { noGuildData } from "../_group";
import { mentionList } from "./_group";

export default defineCommand({
  name: "list",
  description: "Show who is tagged for each word",
  guild: true,
  run(context) {
    const mentions = mentionList(context);
    if (!mentions) return noGuildData;

    const all = mentions.all();
    if (all.length === 0) return "No word tags anyone: the author is tagged.";
    const words = [...new Set(all.map(({ word }) => word))];
    const text = words
      .map((word) => {
        const users = all.filter((item) => item.word === word).map(({ userId }) => userMention(userId));
        return `**${word}**: ${users.join(" ")}`;
      })
      .join("\n");
    return { title: "Tagged users", description: text.slice(0, 4000) };
  },
});
