import type { Cooldowns, CooldownTarget } from "../database/WordRules";

/** What a wait holds back: counting a word of a user, or answering in a scope. */
type Wait = { scope: CooldownTarget; counting: boolean; time: number };

const key = ({ word, userId }: CooldownTarget, counting: boolean) =>
  `${counting ? "count" : "answer"} ${userId ?? "*"} ${word ?? "*"}`;

/**
 * When each user last had each word counted, and when the bot last answered in each scope.
 * Only kept in memory: a restart of the bot ends the waits. A renamed word is a new one here.
 */
class Cooldown {
  private readonly waits = new Map<string, Wait>();

  /**
   * Drop the waits that are over. The seconds are read at each call,
   * so a change of a cooldown applies to the waits already started.
   */
  prune(cooldowns: Cooldowns, now: number) {
    for (const [name, { scope, counting, time }] of this.waits) {
      const seconds = counting ? cooldowns.of(scope.word!, scope.userId!).seconds : cooldowns.seconds(scope);
      if (time <= now - seconds * 1000) this.waits.delete(name);
    }
  }

  /** The milliseconds left of a wait, 0 if there is none. */
  left(scope: CooldownTarget, counting: boolean, seconds: number, now: number): number {
    const wait = this.waits.get(key(scope, counting));
    return wait ? Math.max(0, wait.time + seconds * 1000 - now) : 0;
  }

  start(scope: CooldownTarget, counting: boolean, now: number) {
    this.waits.set(key(scope, counting), { scope, counting, time: now });
  }
}

export { Cooldown };
