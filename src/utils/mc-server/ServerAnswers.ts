import { messageOf } from "./LogParser";

/** There is no answer to a command, for a reason to tell the user. */
class AnswerError extends Error {}

/** How long the server may take, in milliseconds: it may ask Mojang for a player. */
const ANSWER_TIME = 15000;
/** How long an answer may still come after that. */
const LATE_TIME = 60000;

/**
 * Sends commands to the server, and finds their answers in its log.
 */
class ServerAnswers {
  private waiting?: { read: (message: string) => void; stop: () => void };
  /** An answer does not say which command it is for, so they are asked one by one. */
  private last: Promise<unknown> = Promise.resolve();
  /** The last command has no answer yet: it could be taken for the one of the next. */
  private late = false;

  /** @param send Send a command, false if the server is not online. */
  constructor(
    private readonly send: (command: string) => boolean,
    private readonly timeout = ANSWER_TIME,
    private readonly lateTime = LATE_TIME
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

  private askNow(command: string, answer: RegExp) {
    return new Promise<RegExpMatchArray>((resolve, reject) => {
      if (this.late) throw new AnswerError("The server has not answered the last command yet, try again in a minute");

      const end = () => {
        clearTimeout(timer);
        this.waiting = undefined;
        this.late = false;
      };
      let timer = setTimeout(() => {
        this.late = true;
        timer = setTimeout(end, this.lateTime).unref();
        reject(new AnswerError("The server did not give a known answer in time, see its log"));
      }, this.timeout);

      this.waiting = {
        read: (message) => {
          const match = message.match(answer);
          if (!match) return;
          end();
          resolve(match);
        },
        stop: () => {
          end();
          reject(new AnswerError("The server stopped before it answered"));
        },
      };
      if (!this.send(command)) {
        end();
        reject(new AnswerError("The server is not online"));
      }
    });
  }
}

export { AnswerError, ServerAnswers };
