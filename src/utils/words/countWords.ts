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
 * @returns The words to answer, none if the message needs no answer.
 */
function countWords(data: GuildData, message: SaidMessage, now = new Date()): string[] {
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

  data.words.count(counted, userId, now);
  // Only once saved: a failed count must not silence the word
  for (const { scope, counting } of waits) data.cooldown.start(scope, counting, time);
  return answered;
}

export { countWords };
