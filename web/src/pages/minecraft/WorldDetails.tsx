import { FormEvent, useState } from "react";
import type { GuildInfo, WorldInfo } from "../../../../src/utils/web/types";
import { COMMANDS } from "../../api/commands";
import { Select } from "../../components/Select";
import { useChosen } from "../../hooks/useChosen";
import type { Command, Send, SendAll } from "../../hooks/useCommand";
import { WorldMove } from "./WorldMove";

type WorldDetailsProps = {
  world: WorldInfo;
  guilds: GuildInfo[];
  busy: boolean;
  send: Send;
  sendAll: SendAll;
};

/** The forms to rename, describe, restore and move a world, under its row. */
export function WorldDetails({ world, guilds, busy, send, sendAll }: WorldDetailsProps) {
  const [name, setName] = useState(world.name);
  const [description, setDescription] = useState(world.description);
  // The newest comes first
  const [backup, choose] = useChosen(world.backups);
  const changed = name.trim() !== world.name || description.trim() !== world.description;

  const save = (event: FormEvent) => {
    event.preventDefault();
    const changes: Command[] = [];
    if (description.trim() !== world.description) {
      changes.push([COMMANDS.world.describe, world.id, description.trim() || "none"]);
    }
    if (name.trim() !== world.name) changes.push([COMMANDS.world.rename, world.id, name.trim()]);
    sendAll(changes);
  };

  const restore = () => {
    if (!backup) return;
    const time = new Date(backup.time).toLocaleString();
    if (confirm(`Replace ${world.name} by its backup of ${time}? The current world is moved to the trash.`)) {
      send(COMMANDS.world.restore, world.id, backup.id);
    }
  };

  return (
    <div className="grid gap-3">
      <form className="row" onSubmit={save}>
        <input
          aria-label={"Name of " + world.id}
          value={name}
          disabled={busy}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="grow"
          aria-label={"Description of " + world.id}
          placeholder="Description"
          value={description}
          disabled={busy}
          onChange={(e) => setDescription(e.target.value)}
        />
        <button disabled={busy || !changed || !name.trim()}>Save</button>
      </form>
      {backup ? (
        <div className="row">
          <Select
            className="grow"
            label={`Backup of ${world.id}`}
            options={world.backups.map(({ id, time, auto }) => ({
              value: id,
              label: new Date(time).toLocaleString() + (auto ? " (automatic)" : ""),
            }))}
            value={backup.id}
            disabled={busy}
            onChange={choose}
          />
          <button className="danger" disabled={busy || world.running} onClick={restore}>
            Restore
          </button>
        </div>
      ) : (
        <p className="muted text-sm">No backup yet.</p>
      )}
      <WorldMove world={world} guilds={guilds} busy={busy} send={send} />
    </div>
  );
}
