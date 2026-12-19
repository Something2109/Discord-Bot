import { defineCommand } from "../../utils/command/Command";
import { noGuildData, rankingReply, wordList } from "./_group";

export default defineCommand({
  name: "list",
  description: "Show the banned word list",
  guild: true,
  run(context) {
    const list = wordList(context);
    if (!list) return noGuildData;

    return rankingReply("Tracking word list", list.wordList());
  },
});
