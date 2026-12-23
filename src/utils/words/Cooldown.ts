/**
 * When each user last had each word counted. Only kept in memory:
 * a restart of the bot ends the waits. A renamed word is a new one here.
 */
class Cooldown {
  private readonly counted = new Map<string, number>();

  /** @returns The words not waiting, once each. */
  ready(userId: string, words: string[], seconds: number, now: number): string[] {
    const after = now - seconds * 1000;
    for (const [key, time] of this.counted) {
      if (time <= after) this.counted.delete(key);
    }
    return [...new Set(words)].filter((word) => !this.counted.has(`${userId} ${word}`));
  }

  start(userId: string, words: string[], now: number) {
    for (const word of words) this.counted.set(`${userId} ${word}`, now);
  }

  clear() {
    this.counted.clear();
  }
}

export { Cooldown };
