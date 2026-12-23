import { defineCommand } from "../../../utils/command/Command";
import type { WordOptions } from "../../../utils/web/types";
import { wordKey } from "../../../utils/words/findWords";
import { blankWord, matchOptions, noGuildData, suggestWords, wordList } from "../_group";

export default defineCommand<{ word: string; new?: string } & Partial<WordOptions>>({
  name: "edit",
  description: "Change a word or how it is matched, keeping its counts and messages",
  options: [
    { name: "word", description: "The word to change", required: true, autocomplete: suggestWords },
    { name: "new", description: "The new word" },
    ...matchOptions,
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const list = wordList(context);
    if (!list) return noGuildData;

    const { word, new: next, ...options } = context.options;
    if (next === undefined && Object.values(options).every((option) => option === undefined)) {
      return "Give a new word, anywhere, disguised or lookalike.";
    }
    if (next?.trim() === "") return blankWord;
    if (!list.edit(word, { word: next, ...options })) {
      return "The word is not tracked, or the new one already is.";
    }
    // The web panel gives the same word to change only the options
    const renamed = next !== undefined && wordKey(next) !== wordKey(word);
    return `Changed the word ${word}${renamed ? ` to ${next}` : ""}.`;
  },
});
