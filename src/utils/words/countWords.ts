import type { GuildData } from "../database/GuildData";

type SaidMessage = {
  text: string;
  userId: string;
  /** The channel, and the one a thread is in. */
  channelIds: string[];
  roleIds: string[];
};

/**
 * Count the banned words of a message, by the rules of the guild.
 * @returns The words counted, none if the message needs no answer.
 */
function countWords(data: GuildData, message: SaidMessage, now = new Date()): string[] {
  const said = data.words.said(message.text);
  if (said.length === 0 || data.wordRules.isExempt(message.channelIds, message.roleIds)) return [];

  const { userId } = message;
  const secondsOf = data.wordRules.cooldownOf();
  const waiting = data.cooldown.waiting(userId, secondsOf, now.getTime());
  // A word without a cooldown counts every time, one with a cooldown once
  const once = new Set<string>();
  const ready = said.filter((word) => {
    if (secondsOf(word, userId) === 0) return true;
    if (waiting.has(word) || once.has(word)) return false;
    once.add(word);
    return true;
  });
  data.words.count(ready, userId, now);
  // Only once saved: a failed count must not silence the word
  data.cooldown.start(userId, [...once], now.getTime());
  return ready;
}

export { countWords };
