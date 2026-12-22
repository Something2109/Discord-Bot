import { defineCommand } from "../../../utils/command/Command";
import { badReply, noGuildData, sentenceList, showReply, suggestImages } from "../_group";

export default defineCommand<{ message?: string; image?: string }>({
  name: "add",
  description: "Add a message or image the bot may answer a banned word with",
  options: [
    { name: "message", description: "The message to say" },
    { name: "image", description: "An image of the bot to send", autocomplete: suggestImages },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const sentences = sentenceList(context);
    if (!sentences) return noGuildData;

    const sentence = context.options.message?.trim() ?? "";
    const image = context.options.image?.trim() ?? "";
    const invalid = badReply(sentence, image);
    if (invalid) return invalid;
    if (sentences.all().length >= 20) {
      return "There are already 20 messages, remove one first.";
    }

    return sentences.add(sentence, image)
      ? `Added: ${showReply({ sentence, image })}`
      : "That message is already in the list.";
  },
});
