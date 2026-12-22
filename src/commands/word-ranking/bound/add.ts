import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, readBinding, sentenceList, suggestReplyList, suggestWordList } from "../_group";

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

    const added = sentences.bind(read.words, read.ids!);
    return `Bound ${read.ids!.length} message(s) to ${read.words.join(", ")}, ${added} new.`;
  },
});
