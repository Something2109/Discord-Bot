import type { GuildData } from "../database/GuildData";
import type { CooldownTarget } from "../database/WordRules";

type SaidMessage = {
  text: string;
  userId: string;
  /** The channel, and the one a thread is in. */
  channelIds: string[];
  roleIds: string[];
};

/** What happens to a word of a message, before anything is saved. */
type WordPlan = {
  word: string;
  /** How many times it is counted: each time without a cooldown, else once, 0 while the user waits. */
  times: number;
  answered: boolean;
  cooldown: { seconds: number; scope: CooldownTarget };
  /** The milliseconds before the word of the user counts again, 0 if it does now. */
  countLeft: number;
  /** The milliseconds before the scope of the cooldown is answered again, 0 if it is now. */
  answerLeft: number;
};

/**
 * Tell what the rules of the guild do with the banned words of a message, saving nothing.
 * A word with a cooldown counts once for each user in that time,
 * and is answered once in the scope of the cooldown: the guild, the word, the user or both.
 * Every word of a message not waiting is answered at once.
 */
function planWords(data: GuildData, message: SaidMessage, now = new Date()): { exempt: boolean; words: WordPlan[] } {
  const exempt = data.wordRules.isExempt(message.channelIds, message.roleIds);
  const { userId } = message;
  const time = now.getTime();
  const cooldowns = data.wordRules.cooldownOf();
  data.cooldown.prune(cooldowns, time);

  const said = data.words.said(message.text);
  const words = [...new Set(said)].map((word): WordPlan => {
    const cooldown = cooldowns.of(word, userId);
    const { seconds, scope } = cooldown;
    const countLeft = data.cooldown.left({ word, userId }, true, seconds, time);
    const answerLeft = data.cooldown.left(scope, false, seconds, time);
    if (seconds === 0) {
      const times = said.filter((item) => item === word).length;
      return { word, times, answered: true, cooldown, countLeft, answerLeft };
    }
    const times = countLeft > 0 ? 0 : 1;
    return { word, times, answered: times > 0 && answerLeft === 0, cooldown, countLeft, answerLeft };
  });
  return { exempt, words };
}

/**
 * Count the banned words of a message by the rules of the guild, and start their waits.
 * The answer is then given only by the chance of its words.
 * @param random A number from 0 to 1, below the chance to answer.
 * @returns The words to answer, none if the message needs no answer.
 */
function countWords(data: GuildData, message: SaidMessage, now = new Date(), random = Math.random()): string[] {
  const { exempt, words } = planWords(data, message, now);
  if (exempt || words.length === 0) return [];

  const { userId } = message;
  const repeat = ({ word, times }: WordPlan) => Array<string>(times).fill(word);
  const counted = words.flatMap(repeat);
  const answered = words.filter((plan) => plan.answered).flatMap(repeat);
  // A silent bot starts no wait to answer: the next one may be answered
  const silent = answered.length > 0 && random * 100 >= data.chances.of(answered, userId);
  data.words.count(counted, userId, now);

  // Only once saved: a failed count must not silence the word
  const time = now.getTime();
  for (const { word, times, answered: answer, cooldown } of words) {
    if (cooldown.seconds === 0 || times === 0) continue;
    data.cooldown.start({ word, userId }, true, time);
    if (answer && !silent) data.cooldown.start(cooldown.scope, false, time);
  }
  return silent ? [] : answered;
}

export { countWords, planWords, WordPlan, SaidMessage };
