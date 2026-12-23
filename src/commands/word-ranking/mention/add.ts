import { userMention } from "discord.js";
import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, wordList } from "../_group";
import { mentionList, mentionOptions } from "./_group";

export default defineCommand<{ word: string; user: string }>({
  name: "add",
  description: "Tag a user, instead of the author, when a word is said",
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
    if (!/^\d+$/.test(user)) return "Give a user, like @Name or the id.";

    return mentions.add(saved, user)
      ? `${userMention(user)} is now tagged when someone says ${saved}.`
      : `${userMention(user)} is already tagged for ${saved}.`;
  },
});
