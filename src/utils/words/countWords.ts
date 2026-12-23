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

  const seconds = data.wordRules.cooldown;
  const counted = seconds > 0 ? data.cooldown.take(message.userId, said, seconds, now.getTime()) : said;
  data.words.count(counted, message.userId, now);
  return counted;
}

export { countWords };
