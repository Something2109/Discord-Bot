import { userMention } from "discord.js";
import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, wordList } from "../_group";
import { mentionList, mentionOptions } from "./_group";

export default defineCommand<{ word: string; user: string }>({
  name: "remove",
  description: "Stop tagging a user for a word",
  options: mentionOptions,
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const mentions = mentionList(context);
    const words = wordList(context);
    if (!mentions || !words) return noGuildData;

    const { word, user } = context.options;
    const saved = words.find(word);
    if (saved === undefined) return `The word ${word} is not tracked.`;

    return mentions.remove(saved, user)
      ? `${userMention(user)} is no longer tagged for ${saved}.`
      : `${userMention(user)} is not tagged for ${saved}.`;
  },
});
