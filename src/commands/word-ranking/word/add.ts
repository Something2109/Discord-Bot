import { defineCommand } from "../../../utils/command/Command";
import type { WordOptions } from "../../../utils/web/types";
import { blankWord, matchOptions, noGuildData, wordList } from "../_group";

export default defineCommand<{ word: string } & Partial<WordOptions>>({
  name: "add",
  description: "Add a word to track",
  options: [{ name: "word", description: "The word to track", required: true }, ...matchOptions],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const list = wordList(context);
    if (!list) return noGuildData;

    const { word, ...options } = context.options;
    if (!word.trim()) return blankWord;
    return list.add(word, options)
      ? `Added the word ${word} to the tracking list.`
      : "That word is already tracked.";
  },
});
