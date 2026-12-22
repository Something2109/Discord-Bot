import { defineCommand } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { noGuildData, sentenceList, wordList } from "./_group";

export default defineCommand<{ message: string; word?: string }>({
  name: "reply-add",
  description: "Add a message the bot may answer a banned word with",
  options: [
    { name: "message", description: "The message to say", required: true },
    {
      name: "word",
      description: "Only answer this banned word, any word if empty",
      autocomplete: ({ typed, guildId }) =>
        (Database.get(guildId)?.words.wordList() ?? [])
          .map(({ word }) => word!)
          .filter((word) => word.includes(typed.toLowerCase()))
          .map((word) => ({ name: word, value: word })),
    },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const sentences = sentenceList(context);
    if (!sentences) return noGuildData;

    // Keeps the whole list short enough for one Discord embed
    const message = context.options.message.trim();
    if (!message || message.length > 150) {
      return "The message must have 1 to 150 characters.";
    }
    if (sentences.all().length >= 20) {
      return "There are already 20 messages, remove one first.";
    }

    const word = context.options.word?.trim().toLowerCase();
    const words = wordList(context)?.wordList() ?? [];
    if (word && !words.some((tracked) => tracked.word === word)) {
      return `The word ${word} is not in the tracking list.`;
    }

    return sentences.add(message, word)
      ? `Added the message${word ? ` for the word ${word}` : ""}: ${message}`
      : "That message is already in the list.";
  },
});
