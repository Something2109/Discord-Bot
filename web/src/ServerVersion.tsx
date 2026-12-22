import { FormEvent, useState } from "react";
import type { ServerInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { Field } from "./Field";
import { Result } from "./Result";
import { useCommand } from "./useCommand";

type ServerVersionProps = { server: ServerInfo };

export function ServerVersion({ server }: ServerVersionProps) {
  const { result, busy, send } = useCommand();
  const [version, setVersion] = useState("");
  const locked = busy || server.running || !!server.busy;

  const install = (event: FormEvent) => {
    event.preventDefault();
    const id = version.trim();
    if (id && confirm(`Install Minecraft ${id}?`)) send(COMMANDS.version.install, id);
  };

  const update = () => {
    if (confirm("Update to the latest release?")) send(COMMANDS.version.update);
  };

  const installed = server.custom ? "Your own jar" : server.version ?? "None, downloaded on the first start";

  return (
    <section>
      <h2>Server version</h2>
      <dl className="fields">
        <Field name="Installed" value={installed} />
        {server.busy && <Field name="Downloading" value={server.busy} />}
      </dl>
      {server.running && <p className="muted">Stop the server to change its version.</p>}
      <form className="row" onSubmit={install}>
        <input
          aria-label="Version to install"
          placeholder="Like: 1.21.4"
          value={version}
          disabled={locked}
          onChange={(e) => setVersion(e.target.value)}
        />
        <button disabled={locked}>Install</button>
        <button type="button" disabled={locked} onClick={update}>
          Update to latest
        </button>
        <button type="button" disabled={busy} onClick={() => send(COMMANDS.version.current)}>
          Check latest
        </button>
        <button type="button" disabled={busy} onClick={() => send(COMMANDS.version.list)}>
          List releases
        </button>
      </form>
      <Result result={result} busy={busy} onCommand={send} />
    </section>
  );
}
