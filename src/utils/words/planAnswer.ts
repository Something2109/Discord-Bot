import type { GuildData } from "../database/GuildData";
import type { ReplyInfo } from "../web/types";

/** Said when there is no message to answer with. */
const DEFAULT_SENTENCE = "Stop saying the banned word";

/** How the bot answers the words of a message, before one of the replies is picked. */
type AnswerPlan = {
  /** The replies one is picked from, at random. */
  replies: ReplyInfo[];
  /** Said without a reply, if anything. */
  fallback: string | undefined;
  /** The users tagged. */
  tagged: string[];
  /** True if the one tagged is the author. */
  author: boolean;
};

/**
 * The users bound to a word are tagged in place of who said it,
 * with a reply of the word or none at all. Otherwise a reply of the word,
 * else one for any word, else the default sentence.
 */
function planAnswer(data: GuildData, said: string[], authorId: string): AnswerPlan {
  const bound = data.mentions.of(said);
  const author = bound.length === 0;
  return {
    replies: data.sentences.candidates(said, author),
    fallback: author ? DEFAULT_SENTENCE : undefined,
    tagged: author ? [authorId] : bound,
    author,
  };
}

export { planAnswer, AnswerPlan, DEFAULT_SENTENCE };
