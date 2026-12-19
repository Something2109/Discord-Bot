import fs from "fs";
import path from "node:path";

/**
 * The class responsible for saving the important information
 * of the bot to the log files, one file per day.
 */
class FileLog {
  private static readonly logDir = path.join(".", "log");
  private static day?: string;
  private static stream?: fs.WriteStream;
  private static failed = false;

  /**
   * The local date as "YYYY-MM-DD", used as the name of the log file.
   */
  private static today() {
    const date = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
      date.getDate()
    )}`;
  }

  /**
   * Get the stream of today's file, opening a new one when the day changes.
   */
  private static current() {
    const day = FileLog.today();
    if (FileLog.stream && FileLog.day === day) return FileLog.stream;

    FileLog.stream?.end();
    fs.mkdirSync(FileLog.logDir, { recursive: true });

    const stream = fs.createWriteStream(
      path.join(FileLog.logDir, `${day}.txt`),
      { flags: "a" }
    );
    // A failed write should not take the bot down: warn once on the console.
    stream.on("error", (error) => {
      if (!FileLog.failed) {
        FileLog.failed = true;
        console.error(`[LOG][ERROR]: Cannot write the log file: ${error}`);
      }
    });

    FileLog.day = day;
    FileLog.stream = stream;
    return stream;
  }

  /**
   * Push the line into the save list.
   * @param line The line to save.
   */
  static push(line: string) {
    try {
      FileLog.current().write(line + "\n");
    } catch (error) {
      if (!FileLog.failed) {
        FileLog.failed = true;
        console.error(`[LOG][ERROR]: Cannot open the log file: ${error}`);
      }
    }
  }

  /**
   * Write the lines left in the buffer and close the file.
   */
  static close(): Promise<void> {
    const stream = FileLog.stream;
    FileLog.stream = undefined;

    if (!stream) return Promise.resolve();
    return new Promise((resolve) => stream.end(resolve));
  }
}

export default FileLog;
