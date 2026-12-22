import type { LogChunk, LogLine } from "../web/types";

/** How many lines are kept, the older ones are dropped. */
const LIMIT = 500;

/**
 * The last lines of the server, kept after it stops to see why it did.
 */
class LogBuffer {
  private lines: LogLine[] = [];
  private last = 0;

  add(text: string) {
    this.lines.push({ id: ++this.last, text });
    if (this.lines.length > LIMIT) this.lines.shift();
  }

  /** The lines after the id, all of them if the id is from an older run of the bot. */
  since(id = 0): LogChunk {
    const after = id > this.last ? 0 : id;
    return { lines: this.lines.filter((line) => line.id > after), last: this.last };
  }
}

export { LogBuffer };
