import { FormEvent, useState } from "react";
import type { GuildInfo, WorldInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Command, Send, SendAll } from "./useCommand";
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
  const [chosen, setChosen] = useState("");
  // The newest until another is chosen, or once the chosen one is pruned
  const backup = world.backups.find((item) => item.id === chosen) ?? world.backups[0];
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
          <select
            className="grow"
            aria-label={"Backup of " + world.id}
            value={backup.id}
            disabled={busy}
            onChange={(e) => setChosen(e.target.value)}
          >
            {world.backups.map((item) => (
              <option key={item.id} value={item.id}>
                {new Date(item.time).toLocaleString()} {item.auto && "(automatic)"}
              </option>
            ))}
          </select>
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
