import { FormEvent, useState } from "react";
import { COMMANDS } from "../../api/commands";
import { CommandSection } from "../../components/CommandSection";
import { ServerLog } from "./ServerLog";
import { useCommand } from "../../hooks/useCommand";

type ServerConsoleProps = { running: boolean };

export function ServerConsole({ running }: ServerConsoleProps) {
  const { result, busy, send } = useCommand();
  const [line, setLine] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!line.trim()) return;
    if (await send(COMMANDS.server.console, line.trim())) setLine("");
  };

  return (
    <CommandSection title="Server console" result={result} busy={busy} send={send}>
      <ServerLog />
      {!running && <p className="muted">The server is stopped, start it to send commands.</p>}
      <form className="row" onSubmit={submit}>
        <input
          className="grow"
          aria-label="Server console command"
          placeholder="Like: list, say hello, whitelist add Steve"
          value={line}
          disabled={busy || !running}
          onChange={(e) => setLine(e.target.value)}
        />
        <button disabled={busy || !running}>Send</button>
      </form>
    </CommandSection>
  );
}
