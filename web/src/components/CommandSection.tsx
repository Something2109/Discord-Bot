import type { ReactNode } from "react";
import type { PanelResult } from "../../../src/utils/web/types";
import { Result } from "./Result";
import type { Send } from "../hooks/useCommand";

type CommandSectionProps = {
  title: string;
  result?: PanelResult;
  busy: boolean;
  send: Send;
  children?: ReactNode;
};

/** A page of the panel: its title, its content, then the reply of its last command. */
export function CommandSection({ title, result, busy, send, children }: CommandSectionProps) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
      <Result result={result} busy={busy} onCommand={send} />
    </section>
  );
}
