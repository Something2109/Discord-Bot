/** The seconds a user waits before a word counts again, 0 for none. */
type SecondsOf = (word: string, userId: string) => number;

/**
 * When each user last had each word counted. Only kept in memory:
 * a restart of the bot ends the waits. A renamed word is a new one here.
 */
class Cooldown {
  private readonly counted = new Map<string, { word: string; userId: string; time: number }>();

  /**
   * The words of a user still waiting. The seconds are read at each call,
   * so a change of a cooldown applies to the waits already started.
   */
  waiting(userId: string, secondsOf: SecondsOf, now: number): Set<string> {
    for (const [key, item] of this.counted) {
      if (item.time <= now - secondsOf(item.word, item.userId) * 1000) this.counted.delete(key);
    }
    return new Set([...this.counted.values()].filter((item) => item.userId === userId).map(({ word }) => word));
  }

  start(userId: string, words: string[], now: number) {
    for (const word of words) this.counted.set(`${userId} ${word}`, { word, userId, time: now });
  }
}

export { Cooldown, SecondsOf };
