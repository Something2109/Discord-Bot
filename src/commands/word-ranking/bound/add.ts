import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, readBinding, sentenceList, suggestWordList } from "../_group";

export default defineCommand<{ words: string; replies: string }>({
  name: "add",
  description: "Bind messages to words",
  options: [
    {
      name: "words",
      description: "Words separated by commas",
      required: true,
      autocomplete: suggestWordList,
    },
    {
      name: "replies",
      description: "Numbers in reply list, like 1,3",
      required: true,
    },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const sentences = sentenceList(context);
    if (!sentences) return noGuildData;

    const { words, replies } = context.options;
    const read = readBinding(context, words, replies);
    if (typeof read === "string") return read;

    const added = sentences.bind(read.words, read.sentences!);
    return `Bound ${read.sentences!.length} message(s) to ${read.words.join(", ")}, ${added} new.`;
  },
});
