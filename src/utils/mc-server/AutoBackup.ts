type AutoBackupOptions = {
  online: () => boolean;
  /** How many players are in the game. */
  players: () => number;
  /** The minutes between two backups, 0 for none. */
  interval: () => number;
  /** @returns False if there is no new backup. */
  run: () => Promise<boolean>;
};

/**
 * Decides when the running world is backed up: some time after the last one,
 * if someone played since.
 */
class AutoBackup {
  private changed = false;
  private running = false;

  constructor(
    private readonly options: AutoBackupOptions,
    private last = Date.now()
  ) {}

  /** Someone joined: the world changes, even if they leave before the next tick. */
  played() {
    this.changed = true;
  }

  /** Called every minute. */
  async tick(now = Date.now()) {
    const { online, players, interval, run } = this.options;
    if (this.running) return;
    if (!online()) {
      this.last = now;
      this.changed = false;
      return;
    }

    const minutes = interval();
    if (minutes <= 0 || !this.changed || now - this.last < minutes * 60000) return;

    this.last = now;
    // Who is still there goes on changing the world
    this.changed = players() > 0;
    this.running = true;
    try {
      // What was played is still to back up
      if (!(await run())) this.changed = true;
    } finally {
      this.running = false;
    }
  }
}

export { AutoBackup };
