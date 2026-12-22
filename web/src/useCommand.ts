import { useState } from "react";
import type { PanelResult } from "../../src/utils/web/types";
import { usePanel } from "./panelContext";

/** Run commands and keep the reply of the last one, errors included. */
export function useCommand() {
  const { run } = usePanel();
  const [result, setResult] = useState<PanelResult>();
  const [busy, setBusy] = useState(false);

  const send = async (line: string, ...args: string[]) => {
    setBusy(true);
    try {
      setResult(await run(line, args));
    } catch (error) {
      setResult(`${line}: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  return { result, setResult, busy, send };
}

export type Send = ReturnType<typeof useCommand>["send"];
