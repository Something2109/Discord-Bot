/** The world cannot be saved now, for a reason to tell the user. */
class SaveError extends Error {}

/**
 * Runs some work while the world on the disk is whole and does not change.
 * The signal is aborted if the server stops meanwhile: the work must be dropped.
 */
type SaveWorld = <T>(work: (signal: AbortSignal) => Promise<T>) => Promise<T>;

/** How long a big world may take to be saved, in milliseconds. */
const SAVE_TIME = 2 * 60000;

/**
 * Holds the saving of the running server off while its world is copied.
 */
class WorldSave {
  private current?: AbortController;
  private onOff?: () => void;
  private onSaved?: () => void;

  /** @param write Write a command to the server. */
  constructor(
    private readonly write: (command: string) => unknown,
    private readonly timeout = SAVE_TIME
  ) {}

  readonly run: SaveWorld = async (work) => {
    if (this.current) throw new SaveError("The world is already being copied, try again in a moment");
    const controller = new AbortController();
    this.current = controller;
    try {
      await this.flush(controller.signal);
      return await work(controller.signal);
    } finally {
      // Unless the server stopped, and turned it on itself
      if (this.current === controller) this.resume();
    }
  };

  /** The server told that it turned the saving off. */
  off() {
    this.onOff?.();
  }

  /** The server told that it saved the world. */
  saved() {
    this.onSaved?.();
  }

  /** Drop the work: the server is about to write the world, or is gone. */
  stop() {
    const controller = this.current;
    if (!controller) return;
    this.resume();
    controller.abort(new SaveError("The server stopped, or saved its world, before the copy was done"));
  }

  private resume() {
    this.current = undefined;
    this.write("save-on");
  }

  private async flush(signal: AbortSignal) {
    let timer: NodeJS.Timeout | undefined;
    try {
      await new Promise<void>((resolve, reject) => {
        // It answers in order: what it saved before that is an older save
        this.onOff = () => (this.onSaved = resolve);
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        const late = new SaveError("The server did not finish saving its world in time");
        timer = setTimeout(() => reject(late), this.timeout);
        this.write("save-off");
        this.write("save-all flush");
      });
    } finally {
      clearTimeout(timer);
      this.onOff = undefined;
      this.onSaved = undefined;
    }
  }
}

export { SaveError, SaveWorld, WorldSave };
