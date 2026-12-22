import { useEffect } from "react";
import type { PanelResult } from "../../src/utils/web/types";
import { Result } from "./Result";
import { useCommand } from "./useCommand";

type MinecraftProps = { state: PanelResult };

export function Minecraft({ state }: MinecraftProps) {
  const { result, setResult, busy, send } = useCommand();
  // The reply of a button stays until the server changes
  const text = JSON.stringify(state);
  useEffect(() => setResult(undefined), [text, setResult]);

  return (
    <section>
      <h2>Minecraft server</h2>
      <Result result={result ?? state} busy={busy} onCommand={send} />
    </section>
  );
}
