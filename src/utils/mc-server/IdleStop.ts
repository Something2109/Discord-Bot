/** The longest a timer waits: past it, Node runs it at once. */
const MAX_DELAY = 2 ** 31 - 1;

type IdleStopOptions = {
  /** The minutes without players before the stop, 0 for never. */
  minutes: () => number;
  /** True while the server is online without players. */
  idle: () => boolean;
  tell: (description: string) => void;
  stop: () => void;
};

/**
 * Stops the server after some time without players.
 */
class IdleStop {
  private timer?: NodeJS.Timeout;

  constructor(private readonly options: IdleStopOptions) {}

  /** Called after each change of the players. */
  check() {
    const { minutes, idle, tell, stop } = this.options;
    const wait = minutes();
    if (wait <= 0 || !idle()) return this.clear();
    if (this.timer) return;

    tell(`Server has no player playing, close in ${wait} minutes`);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      // Turned off meanwhile
      if (minutes() <= 0) return;
      tell("Server is stopping due to no player playing");
      stop();
    }, Math.min(wait * 60000, MAX_DELAY));
  }

  clear() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}

export { IdleStop, MAX_DELAY };
