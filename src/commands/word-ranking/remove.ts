import { defineCommand } from "../../utils/command/Command";
import { noGuildData, wordList } from "./_group";

export default defineCommand<{ word: string }>({
  name: "remove",
  description: "Remove word from banned list",
  options: [{ name: "word", description: "The word to delete", required: true }],
  guild: true,
  run(context) {
    const list = wordList(context);
    if (!list) return noGuildData;

    const { word } = context.options;
    return list.remove(word)
      ? `Removed the word ${word} from the tracking list.`
      : `Failed to remove the word`;
  },
});
