import fs from "fs";
import path from "node:path";
import { Logger } from "../Logger";

/**
 * The base class of data storing.
 * Contains the base data storing properties and the save and load json functions.
 */
abstract class JsonLoader<T> {
  protected readonly path: string;
  protected list: T[];
  public cacheTime: number;

  protected static logger: Logger;
  private saveCooldown?: NodeJS.Timeout;

  // Loaders with changes not yet written, flushed when the process exits.
  private static pending = new Set<JsonLoader<any>>();

  constructor(filePath: string) {
    if (!JsonLoader.logger) {
      JsonLoader.logger = new Logger("LDR");
    }
    this.list = [];
    this.cacheTime = 1;
    this.path = filePath;
    this.load();
  }

  /**
   * Check if the list contains data or not.
   * @returns true if empty else false.
   */
  public isEmpty(): boolean {
    return this.list.length === 0;
  }

  /**
   * Save the data to Json file.
   */
  protected save() {
    clearTimeout(this.saveCooldown);
    JsonLoader.pending.add(this);
    this.saveCooldown = setTimeout(() => this.flush(), 10000);
  }

  /**
   * Write the unsaved data to the file immediately.
   */
  flush() {
    if (!JsonLoader.pending.delete(this)) return;

    clearTimeout(this.saveCooldown);
    this.saveCooldown = undefined;

    // The folder is gone if the guild was removed, nothing to save then.
    if (!fs.existsSync(path.dirname(this.path))) return;

    fs.writeFileSync(this.path, JSON.stringify(this.list));
    JsonLoader.logger.log(
      `Save ${path.basename(this.path)} to ${path.dirname(this.path)}`
    );
  }

  /**
   * Load the data from Json file.
   */
  protected load() {
    if (fs.existsSync(this.path)) {
      const data = fs.readFileSync(this.path).toString();
      this.list = JSON.parse(data);
      JsonLoader.logger.log(
        `Read ${path.basename(this.path)} from ${path.dirname(this.path)}`
      );
    }
  }
}

process.on("exit", () => {
  JsonLoader["pending"].forEach((loader) => loader.flush());
});

export { JsonLoader };
