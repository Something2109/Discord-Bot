import { defineCommand } from "../../utils/command/Command";
import { noGuildData, rankingReply, wordList } from "./_group";

export default defineCommand<{ user?: string; word?: string }>({
  name: "ranking",
  description: "Show the local ranking of saying banned words",
  options: [
    { name: "user", description: "The user to search", type: "user" },
    { name: "word", description: "The word to search" },
  ],
  guild: true,
  run(context) {
    const list = wordList(context);
    if (!list) return noGuildData;

    const { word, user } = context.options;
    return rankingReply("Ranking", list.ranking(word, user));
  },
});
