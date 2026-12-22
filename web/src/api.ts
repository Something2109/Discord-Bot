import { createContext, useContext, useState } from "react";
import type { PanelResult } from "../../src/utils/web/types";

/** A call of the panel API with the token in a header, never in the address. */
export type Request = (path: string, init?: RequestInit) => Promise<Response>;

export class Refused extends Error {}

export function createRequest(token: string, onRefused: (message: string) => void): Request {
  return async (path, init = {}) => {
    const response = await fetch("/api/" + path, {
      ...init,
      headers: { authorization: "Bearer " + token, ...init.headers },
    });
    if (response.ok) return response;

    const data = await response.json().catch(() => ({}));
    const message = data.error || response.statusText;
    if (response.status === 401 || response.status === 429) onRefused(message);
    throw new Refused(message);
  };
}

export interface Panel {
  request: Request;
  /** Run a command of the bot for the chosen server, then load the state again. */
  run: (line: string, args?: string[]) => Promise<PanelResult>;
}

export const PanelContext = createContext<Panel>(null!);
export const usePanel = () => useContext(PanelContext);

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
