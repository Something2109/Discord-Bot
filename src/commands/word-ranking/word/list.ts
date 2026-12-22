import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, rankingReply, showWord, wordList } from "../_group";

export default defineCommand({
  name: "list",
  description: "Show the tracked words and how often they were said",
  guild: true,
  run(context) {
    const list = wordList(context);
    if (!list) return noGuildData;

    const words = list.wordList().map((item) => ({ word: showWord(item), count: item.count }));
    return rankingReply("Tracking word list", words);
  },
});
