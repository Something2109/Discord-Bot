/**
 * When each user last had each word counted. Only kept in memory:
 * a restart of the bot ends the waits.
 */
class Cooldown {
  private readonly counted = new Map<string, number>();

  /** @returns The words not waiting, once each, which now start to wait. */
  take(userId: string, words: string[], seconds: number, now: number): string[] {
    const after = now - seconds * 1000;
    for (const [key, time] of this.counted) {
      if (time <= after) this.counted.delete(key);
    }

    const ready = [...new Set(words)].filter((word) => !this.counted.has(`${userId} ${word}`));
    for (const word of ready) this.counted.set(`${userId} ${word}`, now);
    return ready;
  }
}

export { Cooldown };
