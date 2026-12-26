import { useState } from "react";
import type { PanelResult } from "../../../src/utils/web/types";
import { usePanel } from "../api/panelContext";

/** A command line, then its values. */
type Command = [line: string, ...args: string[]];

const textOf = (reply: PanelResult) => (typeof reply === "string" ? reply : reply.description);

/** Run commands and keep the reply, errors included. */
export function useCommand() {
  const { run } = usePanel();
  const [result, setResult] = useState<PanelResult>();
  const [busy, setBusy] = useState(false);

  /**
   * Run commands one after the other, and keep the replies of all: any of them may be refused.
   * @returns True if the bot answered all of them, so a form knows when to forget what is typed.
   */
  const sendAll = async (commands: Command[]) => {
    setBusy(true);
    let answered = true;
    const replies: PanelResult[] = [];
    for (const [line, ...args] of commands) {
      try {
        replies.push(await run(line, args));
      } catch (error) {
        answered = false;
        replies.push(`${line}: ${(error as Error).message}`);
      }
    }
    setResult(replies.length === 1 ? replies[0] : replies.map(textOf).join("\n"));
    setBusy(false);
    return answered;
  };
  const send = (...command: Command) => sendAll([command]);
  return { result, setResult, busy, send, sendAll };
}

export type { Command };
export type Send = ReturnType<typeof useCommand>["send"];
export type SendAll = ReturnType<typeof useCommand>["sendAll"];
