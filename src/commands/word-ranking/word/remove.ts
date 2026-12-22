import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, suggestWords, wordList } from "../_group";

export default defineCommand<{ word: string }>({
  name: "remove",
  description: "Remove a word, with its counts and messages",
  options: [
    { name: "word", description: "The word to remove", required: true, autocomplete: suggestWords },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const list = wordList(context);
    if (!list) return noGuildData;

    const { word } = context.options;
    return list.remove(word)
      ? `Removed the word ${word} from the tracking list.`
      : "That word is not tracked.";
  },
});
