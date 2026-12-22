import { defineCommand } from "../../../utils/command/Command";
import { badReply, noGuildData, sentenceList, showReply, suggestImages, suggestReply } from "../_group";

export default defineCommand<{ number: number; message?: string; image?: string }>({
  name: "edit",
  description: "Change the text or the image of a message",
  options: [
    {
      name: "number",
      description: "The number in reply list",
      type: "integer",
      required: true,
      autocomplete: suggestReply,
    },
    { name: "message", description: "The new text, none to remove it" },
    { name: "image", description: "The new image, none to remove it", autocomplete: suggestImages },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const sentences = sentenceList(context);
    if (!sentences) return noGuildData;

    const old = sentences.all()[context.options.number - 1];
    if (!old) return "No message has that number.";

    const pick = (typed: string | undefined, current: string) => {
      const value = typed?.trim();
      return !value ? current : value === "none" ? "" : value;
    };
    const sentence = pick(context.options.message, old.sentence);
    const image = pick(context.options.image, old.image);
    const invalid = badReply(sentence, image);
    if (invalid) return invalid;

    return sentences.edit(old.id, { sentence, image })
      ? `Changed to: ${showReply({ sentence, image })}`
      : "That message is already in the list.";
  },
});
