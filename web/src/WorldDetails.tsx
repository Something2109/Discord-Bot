import { FormEvent, useState } from "react";
import type { GuildInfo, WorldInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";
import { WorldMove } from "./WorldMove";

type WorldDetailsProps = {
  world: WorldInfo;
  guilds: GuildInfo[];
  busy: boolean;
  send: Send;
};

/** The forms to rename, describe, restore and move a world, under its row. */
export function WorldDetails({ world, guilds, busy, send }: WorldDetailsProps) {
  const [name, setName] = useState(world.name);
  const [description, setDescription] = useState(world.description);
  const [chosen, setChosen] = useState("");
  // The newest until another is chosen, or once the chosen one is pruned
  const backup = world.backups.find((item) => item.id === chosen) ?? world.backups[0];
  const changed = name.trim() !== world.name || description.trim() !== world.description;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (description.trim() && description.trim() !== world.description) {
      await send(COMMANDS.world.describe, world.id, description.trim());
    }
    if (name.trim() && name.trim() !== world.name) await send(COMMANDS.world.rename, world.id, name.trim());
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
        <button disabled={busy || !changed}>Save</button>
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
