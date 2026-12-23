import { userMention } from "discord.js";
import { defineGroup, GuildContext, OptionSpec } from "../../../utils/command/Command";
import type { CooldownTarget } from "../../../utils/database/WordRules";
import { suggestWords, wordList } from "../_group";

export default defineGroup({
  description: "Count each word of a user once in some time, for the server, a word or a user",
});

export const LONGEST = 86400;

/** The word and the user a cooldown may be for. */
export const targetOptions: OptionSpec[] = [
  { name: "word", description: "Only for this word", autocomplete: suggestWords },
  { name: "user", description: "Only for this user", type: "user" },
];

/**
 * Read the word and the user typed, the word as it is saved.
 * @returns Who the cooldown is for, or why it cannot be.
 */
export function readTarget(context: GuildContext<{ word?: string; user?: string }>): CooldownTarget | string {
  const { word, user } = context.options;
  const saved = word?.trim() ? wordList(context)?.find(word) : undefined;
  if (word?.trim() && saved === undefined) return `The word ${word} is not tracked.`;
  if (user && !/^\d+$/.test(user)) return "Give a user, like @Name or the id.";
  return { word: saved, userId: user || undefined };
}

/** Who a cooldown is for, in words. */
export function showTarget({ word, userId }: CooldownTarget) {
  const user = userId ? userMention(userId) : "";
  if (word && user) return `${word} for ${user}`;
  return word ?? (user ? `every word of ${user}` : "the server");
}
