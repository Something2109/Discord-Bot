import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, sentenceList, showReply, suggestReply } from "../_group";

export default defineCommand<{ number: number }>({
  name: "remove",
  description: "Remove a message by its number in reply list",
  options: [
    {
      name: "number",
      description: "The number of the message",
      type: "integer",
      required: true,
      autocomplete: suggestReply,
    },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const sentences = sentenceList(context);
    if (!sentences) return noGuildData;

    const reply = sentences.all()[context.options.number - 1];
    if (!reply) return "No message has that number.";

    sentences.remove(reply.id);
    return `Removed the message: ${showReply(reply)}`;
  },
});
