import { useState } from "react";
import type { PanelResult } from "../../src/utils/web/types";
import { usePanel } from "./panelContext";

/** A command line, then its values. */
type Command = [line: string, ...args: string[]];

const textOf = (reply: PanelResult) => (typeof reply === "string" ? reply : reply.description);

/** Run commands and keep the reply, errors included. */
export function useCommand() {
  const { run } = usePanel();
  const [result, setResult] = useState<PanelResult>();
  const [busy, setBusy] = useState(false);

  const replyTo = ([line, ...args]: Command): Promise<PanelResult> =>
    run(line, args).catch((error: Error) => `${line}: ${error.message}`);
  /** Run commands one after the other, and keep the replies of all: any of them may be refused. */
  const sendAll = async (commands: Command[]) => {
    setBusy(true);
    const replies: PanelResult[] = [];
    for (const command of commands) replies.push(await replyTo(command));
    setResult(replies.length === 1 ? replies[0] : replies.map(textOf).join("\n"));
    setBusy(false);
  };
  const send = (...command: Command) => sendAll([command]);
  return { result, setResult, busy, send, sendAll };
}

export type { Command };
export type Send = ReturnType<typeof useCommand>["send"];
export type SendAll = ReturnType<typeof useCommand>["sendAll"];
