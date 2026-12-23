import { messageOf } from "./LogParser";

/** There is no answer to a command, for a reason to tell the user. */
class AnswerError extends Error {}

/** How long the server may take, in milliseconds: it may ask Mojang for a player. */
const ANSWER_TIME = 15000;

/**
 * Sends commands to the server, and finds their answers in its log.
 */
class ServerAnswers {
  private waiting?: { read: (message: string) => void; stop: () => void };
  /** An answer does not say which command it is for, so they are asked one by one. */
  private last: Promise<unknown> = Promise.resolve();

  /** @param send Send a command, false if the server is not online. */
  constructor(
    private readonly send: (command: string) => boolean,
    private readonly timeout = ANSWER_TIME
  ) {}

  /**
   * @param answer All the answers the command may have.
   * @returns The match of the answer.
   */
  ask(command: string, answer: RegExp): Promise<RegExpMatchArray> {
    const asked = this.last.then(() => this.askNow(command, answer));
    this.last = asked.catch(() => undefined);
    return asked;
  }

  /** Read a line of the log. */
  read(line: string) {
    const message = messageOf(line);
    if (message !== undefined) this.waiting?.read(message);
  }

  /** The server is gone. */
  stop() {
    this.waiting?.stop();
  }

  private async askNow(command: string, answer: RegExp) {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await new Promise<RegExpMatchArray>((resolve, reject) => {
        this.waiting = {
          read: (message) => {
            const match = message.match(answer);
            if (match) resolve(match);
          },
          stop: () => reject(new AnswerError("The server stopped before it answered")),
        };
        const late = new AnswerError("The server did not give a known answer in time, see its log");
        timer = setTimeout(() => reject(late), this.timeout);
        if (!this.send(command)) reject(new AnswerError("The server is not online"));
      });
    } finally {
      clearTimeout(timer);
      this.waiting = undefined;
    }
  }
}

export { AnswerError, ServerAnswers };
