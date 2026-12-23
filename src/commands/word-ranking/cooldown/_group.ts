import { userMention } from "discord.js";
import { defineGroup } from "../../../utils/command/Command";
import type { CooldownTarget } from "../../../utils/database/WordRules";

export default defineGroup({
  description: "Keep the bot silent for some time after an answer, in the server, for a word, a user or both",
});

export const LONGEST = 86400;

/** What the bot is silent for after an answer, in words. */
export function showScope({ word, userId }: CooldownTarget) {
  if (word && userId) return `${word} from ${userMention(userId)}`;
  return word ?? (userId ? `every word from ${userMention(userId)}` : "every word from everyone");
}
