import type { GuildData } from "../database/GuildData";
import type { CooldownTarget } from "../database/WordRules";

type SaidMessage = {
  text: string;
  userId: string;
  /** The channel, and the one a thread is in. */
  channelIds: string[];
  roleIds: string[];
};

/**
 * Count the banned words of a message, by the rules of the guild.
 * A word with a cooldown counts once for each user in that time,
 * and is answered once in the scope of the cooldown: the guild, the word, the user or both.
 * The answer is then given only by the chance of its words.
 * @param random A number from 0 to 1, below the chance to answer.
 * @returns The words to answer, none if the message needs no answer.
 */
function countWords(data: GuildData, message: SaidMessage, now = new Date(), random = Math.random()): string[] {
  const said = data.words.said(message.text);
  if (said.length === 0 || data.wordRules.isExempt(message.channelIds, message.roleIds)) return [];

  const { userId } = message;
  const time = now.getTime();
  const cooldowns = data.wordRules.cooldownOf();
  data.cooldown.prune(cooldowns, time);

  const counted: string[] = [];
  const answered: string[] = [];
  const waits: { scope: CooldownTarget; counting: boolean }[] = [];
  for (const word of said) {
    const { seconds, scope } = cooldowns.of(word, userId);
    if (seconds === 0) {
      counted.push(word);
      answered.push(word);
      continue;
    }
    const own = { word, userId };
    if (counted.includes(word) || data.cooldown.isWaiting(own, true)) continue;
    counted.push(word);
    waits.push({ scope: own, counting: true });
    // Only the waits of earlier messages: every word of this one is answered at once
    if (data.cooldown.isWaiting(scope, false)) continue;
    answered.push(word);
    waits.push({ scope, counting: false });
  }

  // A silent bot starts no wait to answer: the next one may be answered
  const silent = answered.length > 0 && random * 100 >= data.chances.of(answered, userId);
  data.words.count(counted, userId, now);
  // Only once saved: a failed count must not silence the word
  for (const { scope, counting } of waits) {
    if (counting || !silent) data.cooldown.start(scope, counting, time);
  }
  return silent ? [] : answered;
}

export { countWords };
