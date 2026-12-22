import { defineCommand } from "../../../utils/command/Command";
import type { TrackedWord } from "../../../utils/web/types";
import { noGuildData, rankingReply, wordList } from "../_group";

function showWord({ word, anywhere, disguised }: TrackedWord) {
  const options = [anywhere && "anywhere", disguised && "disguised"].filter(Boolean);
  return options.length > 0 ? `${word} (${options.join(", ")})` : word;
}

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
