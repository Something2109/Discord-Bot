import readline from "readline";
import FileLog from "./File";

class ConsoleLineInterface {
  // Created when the command listener is added, so that importing
  // this file does not take over the standard input.
  private static terminal?: readline.Interface;
  private static timeout?: NodeJS.Timeout;
  private static promptText = "> ";
  private static completer?: (line: string) => Promise<[string[], string]>;
  private static exitHooks: Array<() => Promise<unknown>> = [];
  private static exiting = false;

  /**
   * Run a function before the program exits, like stopping a server.
   * The program waits for it at most 2 minutes.
   */
  public static onExit(hook: () => Promise<unknown>) {
    ConsoleLineInterface.exitHooks.push(hook);
  }

  /**
   * Set the function finding the Tab completions of the input line.
   */
  public static setCompleter(
    completer: (line: string) => Promise<[string[], string]>
  ) {
    ConsoleLineInterface.completer = completer;
  }

  /**
   * Change the text shown before the input line.
   * @param text The new prompt, like "My server> ".
   */
  public static setPrompt(text: string) {
    ConsoleLineInterface.promptText = text;
    ConsoleLineInterface.terminal?.setPrompt(text);
  }

  /**
   * Print a line to the console without messing up the input line.
   * @param message The message to print.
   */
  public static print(message: string) {
    ConsoleLineInterface.pause();

    console.log(message);
  }

  /**
   * Print an error line to the console without messing up the input line.
   * @param message The error message to print.
   */
  public static error(message: string) {
    ConsoleLineInterface.pause();

    console.error(message);
  }

  /**
   * Pause the input interface for a bit of time before it is enabled again.
   * Will refresh the pause time each time called.
   */
  public static pause() {
    const terminal = ConsoleLineInterface.terminal;
    if (!terminal) return;

    if (!ConsoleLineInterface.timeout) {
      terminal.pause();
    } else {
      clearTimeout(ConsoleLineInterface.timeout);
    }

    ConsoleLineInterface.timeout = setTimeout(() => {
      ConsoleLineInterface.timeout = undefined;
      // Closed meanwhile if the input ended
      if (ConsoleLineInterface.terminal === terminal) terminal.prompt();
    }, 1000);
  }

  /**
   * Create a new readline interface with the specified input and output.
   * @param input Readable stream to be used as input for the interface to read.
   * @param output Writable stream to be used as output for the interface to write to.
   * @returns The new interface.
   */
  private static createInterface(
    input: NodeJS.ReadableStream,
    output: NodeJS.WritableStream
  ): readline.Interface {
    const newInterface = readline.createInterface({
      input,
      output,
      completer: (
        line: string,
        callback: (error: Error | null, result?: [string[], string]) => void
      ) => {
        const complete = ConsoleLineInterface.completer;
        if (!complete) return callback(null, [[], line]);
        // A failed completion shows nothing rather than stopping the input
        complete(line).then(
          (result) => callback(null, result),
          () => callback(null, [[], line])
        );
      },
    });
    newInterface.on("SIGINT", () => ConsoleLineInterface.exit());
    // Without a terminal, like in a service, the input ends at once:
    // keep running and print the lines without the input line
    newInterface.on("close", () => {
      if (ConsoleLineInterface.terminal === newInterface) ConsoleLineInterface.terminal = undefined;
    });
    return newInterface;
  }

  /**
   * The function called when there's an exit signal from the console like
   * the exit command or the sigint signal from the interface.
   * @returns The string indicate the exit of the program.
   */
  static exit(code = 0) {
    if (ConsoleLineInterface.exiting) return;
    ConsoleLineInterface.exiting = true;
    ConsoleLineInterface.terminal?.close();

    const hooks = Promise.allSettled(
      ConsoleLineInterface.exitHooks.map((hook) => hook())
    );
    const limit = new Promise((resolve) => setTimeout(resolve, 120_000).unref());
    Promise.race([hooks, limit])
      // Wait for the log lines left in the buffer to be written
      .then(() => FileLog.close())
      .finally(() => process.exit(code));
  }

  /**
   * Add command listener to the cli interface.
   * @param commands The collection of commands to be listened.
   */
  static addCommandListener(executor: (input: string) => void) {
    const terminal = (ConsoleLineInterface.terminal ??=
      ConsoleLineInterface.createInterface(process.stdin, process.stdout));

    terminal.setPrompt(ConsoleLineInterface.promptText);
    terminal.removeAllListeners("line");
    terminal.on("line", executor);
  }
}

export default ConsoleLineInterface;
