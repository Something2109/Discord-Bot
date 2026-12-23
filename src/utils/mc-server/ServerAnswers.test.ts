import assert from "node:assert/strict";
import { AnswerError, ServerAnswers } from "./ServerAnswers";

describe("ServerAnswers", () => {
  const line = (message: string) => `[12:00:00] [Server thread/INFO]: ${message}`;
  let sent: string[];
  let online: boolean;
  let answers: ServerAnswers;
  const turn = () => new Promise(setImmediate);

  beforeEach(() => {
    sent = [];
    online = true;
    answers = new ServerAnswers((command) => online && sent.push(command) > 0, 20, 60);
  });

  it("gives the line of the server answering the command", async () => {
    const answer = answers.ask("whitelist add Steve", /^Added (\w+)$/);
    await turn();
    assert.deepEqual(sent, ["whitelist add Steve"]);
    answers.read(line("Something else"));
    answers.read(line("<Alex> Added Alex"));
    answers.read(line("[Alex: Added Alex]"));
    answers.read("Added Alex");
    answers.read("[12:00:00 INFO]: Added Steve");
    assert.equal((await answer)[1], "Steve");
  });

  it("asks one command at a time", async () => {
    const first = answers.ask("one", /^(done)$/);
    const second = answers.ask("two", /^(done)$/);
    await turn();
    assert.deepEqual(sent, ["one"]);
    answers.read(line("done"));
    await first;
    await turn();
    assert.deepEqual(sent, ["one", "two"]);
    answers.read(line("done"));
    await second;
  });

  it("never takes a late answer for the one of the next command", async () => {
    const first = answers.ask("one", /^done$/);
    const queued = answers.ask("two", /^done$/);
    await assert.rejects(first, AnswerError);
    await assert.rejects(queued, /has not answered the last command/);
    assert.deepEqual(sent, ["one"]);
    answers.read(line("done"));

    const next = answers.ask("three", /^done$/);
    await turn();
    answers.read(line("done"));
    await next;
  });

  it("does not wait forever for a late answer", async () => {
    await assert.rejects(answers.ask("one", /^done$/), AnswerError);
    await new Promise((resolve) => setTimeout(resolve, 90));
    const next = answers.ask("two", /^done$/);
    await turn();
    answers.read(line("done"));
    await next;
  });

  it("tells when the server is not there, and goes on", async () => {
    online = false;
    await assert.rejects(answers.ask("two", /^done$/), /not online/);
    online = true;

    const stopped = answers.ask("three", /^done$/);
    await turn();
    answers.stop();
    await assert.rejects(stopped, /stopped/);
    const next = answers.ask("four", /^done$/);
    await turn();
    answers.read(line("done"));
    await next;
  });
});
