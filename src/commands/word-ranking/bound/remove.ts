import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, readBinding, sentenceList, suggestReplyList, suggestWordList } from "../_group";

export default defineCommand<{ words: string; replies?: string }>({
  name: "remove",
  description: "Unbind messages from words",
  options: [
    {
      name: "words",
      description: "Words separated by commas",
      required: true,
      autocomplete: suggestWordList,
    },
    {
      name: "replies",
      description: "Numbers like 1,3, every message if empty",
      autocomplete: suggestReplyList,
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

    const removed = sentences.unbind(read.words, read.ids);
    return `Removed ${removed} binding(s) of ${read.words.join(", ")}.`;
  },
});
