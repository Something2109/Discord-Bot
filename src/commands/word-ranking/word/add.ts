import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, wordList } from "../_group";

export default defineCommand<{ word: string }>({
  name: "add",
  description: "Add a word to track",
  options: [{ name: "word", description: "The word to track", required: true }],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const list = wordList(context);
    if (!list) return noGuildData;

    const { word } = context.options;
    return list.add(word)
      ? `Added the word ${word} to the tracking list.`
      : "That word is already tracked.";
  },
});
