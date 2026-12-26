import { useState } from "react";
import type { PanelResult } from "../../../../src/utils/web/types";
import { CommandSection } from "../../components/CommandSection";
import { useCommand } from "../../hooks/useCommand";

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

  return <CommandSection title="Server status" result={result ?? state} busy={busy} send={send} />;
}
