import { defineCommand } from "../../../utils/command/Command";
import { badMessage, noGuildData, sentenceList } from "../_group";

export default defineCommand<{ message: string }>({
  name: "add",
  description: "Add a message the bot may answer a banned word with",
  options: [
    { name: "message", description: "The message to say", required: true },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const sentences = sentenceList(context);
    if (!sentences) return noGuildData;

    const message = context.options.message.trim();
    const invalid = badMessage(message);
    if (invalid) return invalid;
    if (sentences.all().length >= 20) {
      return "There are already 20 messages, remove one first.";
    }

    return sentences.add(message)
      ? `Added the message: ${message}`
      : "That message is already in the list.";
  },
});
