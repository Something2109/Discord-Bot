import { FormEvent, useState } from "react";
import type { ServerInfo, WorldInfo } from "../../../../src/utils/web/types";
import { COMMANDS } from "../../api/commands";
import { Field } from "../../components/Field";
import { Result } from "../../components/Result";
import { Select } from "../../components/Select";
import { useChosen } from "../../hooks/useChosen";
import { useCommand } from "../../hooks/useCommand";
import { useVersions } from "../../hooks/useVersions";
import { VersionTable } from "./VersionTable";

type ServerVersionProps = { server: ServerInfo; worlds: WorldInfo[] };

export function ServerVersion({ server, worlds }: ServerVersionProps) {
  const { result, busy, send } = useCommand();
  const [version, setVersion] = useState("");
  const [world, choose] = useChosen(worlds, worlds.find((item) => item.running) ?? worlds[0]);
  // The bot refuses to change the version of its own jar, so the buttons say it first
  const locked = busy || !world || world.running || !!server.busy || server.custom;
  const named = world ? [world.id] : [];
  // A download or a change of a world changes what is downloaded
  const { list, error } = useVersions(`${server.busy ?? ""}|${worlds.map((item) => item.version).join(",")}`);

  const putOn = (id: string) => {
    if (id && world && confirm(`Put ${world.name} on Minecraft ${id}?`)) send(COMMANDS.version.install, id, world.id);
  };
  const install = (event: FormEvent) => {
    event.preventDefault();
    putOn(version.trim());
  };

  const update = () => {
    if (world && confirm(`Put ${world.name} on the latest release?`)) send(COMMANDS.version.update, world.id);
  };

  const installed = server.custom
    ? "Your own jar, for every world"
    : world?.version ?? "Not set, the latest release at its first start";

  return (
    <section>
      <h2>World version</h2>
      {worlds.length === 0 && <p className="muted">No world, create one from the bot console.</p>}
      {world && (
        <div className="row">
          <Select
            className="grow"
            label="World to change the version of"
            options={worlds.map(({ id, name, running }) => ({
              value: id,
              label: `${name} (${id})${running ? " (running)" : ""}`,
            }))}
            value={world.id}
            disabled={busy}
            onChange={choose}
          />
        </div>
      )}
      <dl className="fields">
        {world && <Field name="Version" value={installed} />}
        {server.busy && <Field name="Downloading" value={server.busy} />}
      </dl>
      {server.custom && <p className="muted">MC_DIR is your own jar: change it in .env to change the version.</p>}
      {!server.custom && world?.running && (
        <p className="muted">Stop the server to change the version of this world.</p>
      )}
      <form className="row" onSubmit={install}>
        <input
          aria-label="Version to install"
          placeholder="Another version, like 24w14a"
          value={version}
          disabled={locked}
          onChange={(e) => setVersion(e.target.value)}
        />
        <button disabled={locked}>Install</button>
        <button type="button" disabled={locked} onClick={update}>
          Update to latest
        </button>
        <button type="button" disabled={busy} onClick={() => send(COMMANDS.version.current, ...named)}>
          Check latest
        </button>
      </form>
      <Result result={result} busy={busy} onCommand={send} />
      <h3>Versions</h3>
      <VersionTable
        list={list}
        error={error}
        current={server.custom ? undefined : world?.version}
        locked={locked}
        onUse={putOn}
      />
    </section>
  );
}
