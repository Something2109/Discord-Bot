import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, suggestWords, wordList } from "../_group";

export default defineCommand<{ word: string; new: string }>({
  name: "edit",
  description: "Change a word, keeping its counts and messages",
  options: [
    { name: "word", description: "The word to change", required: true, autocomplete: suggestWords },
    { name: "new", description: "The new word", required: true },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const list = wordList(context);
    if (!list) return noGuildData;

    const { word, new: next } = context.options;
    return list.edit(word, { word: next })
      ? `Changed the word ${word} to ${next}.`
      : "The word is not tracked, or the new one already is.";
  },
});
