import { defineCommand } from "../../utils/command/Command";
import { noGuildData, sentenceList } from "./_group";

export default defineCommand<{ number: number }>({
  name: "reply-remove",
  description: "Remove a reply message by its number in reply-list",
  options: [
    {
      name: "number",
      description: "The number of the message",
      type: "integer",
      required: true,
    },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const sentences = sentenceList(context);
    if (!sentences) return noGuildData;

    const message = sentences.all()[context.options.number - 1]?.sentence;
    if (!message) return "No message has that number.";

    sentences.remove(message);
    return `Removed the message: ${message}`;
  },
});
