import { useState } from "react";
import type { PanelResult } from "../../src/utils/web/types";
import { Result } from "./Result";
import { useCommand } from "./useCommand";

type MinecraftProps = { state: PanelResult };

export function Minecraft({ state }: MinecraftProps) {
  const { result, setResult, busy, send } = useCommand();
  // The reply of a button stays until the server changes. Not a key: the state loads again before the reply comes
  const text = JSON.stringify(state);
  const [seen, setSeen] = useState(text);
  if (text !== seen) {
    setSeen(text);
    setResult(undefined);
  }

  return (
    <section>
      <h2>Server status</h2>
      <Result result={result ?? state} busy={busy} onCommand={send} />
    </section>
  );
}
