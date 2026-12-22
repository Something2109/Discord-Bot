import { defineCommand } from "../../../utils/command/Command";
import { badMessage, noGuildData, sentenceList } from "../_group";

export default defineCommand<{ number: number; message: string }>({
  name: "edit",
  description: "Change the text of a message",
  options: [
    { name: "number", description: "The number in reply list", type: "integer", required: true },
    { name: "message", description: "The new text", required: true },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const sentences = sentenceList(context);
    if (!sentences) return noGuildData;

    const old = sentences.all()[context.options.number - 1];
    if (!old) return "No message has that number.";

    const message = context.options.message.trim();
    const invalid = badMessage(message);
    if (invalid) return invalid;

    return sentences.edit(old.sentence, message)
      ? `Changed the message to: ${message}`
      : "That message is already in the list.";
  },
});
