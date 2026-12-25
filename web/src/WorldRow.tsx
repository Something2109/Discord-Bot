import { FormEvent, useState } from "react";
import type { GuildInfo, WorldInfo, WorldStatus } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";
import { WorldMove } from "./WorldMove";

const STATUS_TEXT: Record<WorldStatus, string> = {
  ready: "Saved",
  new: "New, generated on the first start",
};

type WorldRowProps = {
  world: WorldInfo;
  guilds: GuildInfo[];
  serverRunning: boolean;
  busy: boolean;
  send: Send;
};

export function WorldRow({ world, guilds, serverRunning, busy, send }: WorldRowProps) {
  const [name, setName] = useState(world.name);
  const [description, setDescription] = useState(world.description);
  const [chosen, setChosen] = useState("");
  const serverName = guilds.find((item) => item.id === world.guild)?.name ?? world.guild;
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

  const saved = world.modified && ` ${new Date(world.modified).toLocaleString()}`;

  return (
    <li className="card">
      <strong>
        {world.name}
        {world.running ? " (running)" : ""}
      </strong>
      <div className="muted">
        {world.folder} · {STATUS_TEXT[world.status]}
        {saved} · {world.guild ? serverName : "Not in a server"} ·{" "}
        {world.version ? "Minecraft " + world.version : "Version set at its first start"}
      </div>
      {world.fileError && (
        <p className="error" role="alert">
          Broken bot-world.json: {world.fileError}
        </p>
      )}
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
      <div className="row">
        <button
          className="success"
          disabled={busy || serverRunning}
          onClick={() => send(COMMANDS.server.start, world.id)}
        >
          Start
        </button>
        <button
          disabled={busy || world.status !== "ready"}
          onClick={() => send(COMMANDS.world.backup, world.id)}
        >
          Back up
        </button>
      </div>
      {backup && (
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
      )}
      <WorldMove world={world} guilds={guilds} busy={busy} send={send} />
    </li>
  );
}
