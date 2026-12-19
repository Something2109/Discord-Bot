import { inspect } from "node:util";
import ConsoleLineInterface from "./logging/Console";
import FileLog from "./logging/File";

/**
 * Format a date as "YYYY-MM-DD HH:mm:ss" in the local time,
 * the same on every machine whatever its locale.
 */
function timestamp(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(
    date.getSeconds()
  )}`;
  return `${day} ${time}`;
}

/**
 * Turn anything thrown or rejected into a readable string:
 * the stack of an error and of its causes, a string as it is,
 * and any other value inspected.
 */
function formatError(error: unknown, depth = 0): string {
  if (error instanceof Error) {
    let text = error.stack ?? `${error.name}: ${error.message}`;

    if (error instanceof AggregateError) {
      error.errors.forEach((inner, index) => {
        text += `\n  [${index}] ${formatError(inner, depth + 1)}`;
      });
    }
    // Error.cause is not in the ES2021 typings
    const cause = (error as { cause?: unknown }).cause;
    if (cause !== undefined && depth < 5) {
      text += `\nCaused by: ${formatError(cause, depth + 1)}`;
    }
    return text;
  }

  if (typeof error === "string") return error;

  return inspect(error, { depth: 3 });
}

/**
 * Use to log the server logging text to the CLI and save to file.
 */
class Logger {
  private src: string;

  constructor(src: string) {
    this.src = src;
  }

  private format(level: string, message: string) {
    const tag = level ? `[${level}]` : "";
    return `[${timestamp()}][${this.src}]${tag}: ${message}`;
  }

  /**
   * Use to print directly to the console line
   * without saving it to the log file.
   * Used to print extra information from a command.
   * @param message The message to print.
   */
  public print(message: string) {
    ConsoleLineInterface.print(message);
  }

  /**
   * Print the message to the CLI and push to the save log.
   * Used to print important information like executing a command or
   * state change of an object.
   * @param message The message to save.
   */
  public log(message: string) {
    const log = this.format("", message);

    ConsoleLineInterface.print(log);
    FileLog.push(log);
  }

  /**
   * Print a warning to the CLI and push to the save log.
   * Used for problems the bot can keep running with.
   * @param message The warning to save.
   */
  public warn(message: string) {
    const log = this.format("WARNING", message);

    ConsoleLineInterface.error(log);
    FileLog.push(log);
  }

  /**
   * Print the error to the CLI and push to save queue.
   * @param error The error to log, of any type.
   * @param context An optional line telling what was being done.
   */
  public error(error: unknown, context?: string) {
    const message = formatError(error);
    const log = this.format(
      "ERROR",
      context ? `${context}\n${message}` : message
    );

    ConsoleLineInterface.error(log);
    FileLog.push(log);
  }
}

export { Logger, formatError, timestamp };
