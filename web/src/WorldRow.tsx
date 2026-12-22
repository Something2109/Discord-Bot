import { FormEvent, useState } from "react";
import type { GuildInfo, WorldInfo, WorldStatus } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";

const STATUS_TEXT: Record<WorldStatus, string> = {
  ready: "Saved",
  new: "New, generated on the first start",
  missing: "Folder missing",
};

type WorldRowProps = {
  world: WorldInfo;
  guilds: GuildInfo[];
  /** The chosen server, the one whose access changes. */
  guild: string;
  serverRunning: boolean;
  busy: boolean;
  send: Send;
};

export function WorldRow({ world, guilds, guild, serverRunning, busy, send }: WorldRowProps) {
  const [name, setName] = useState(world.name);
  const [description, setDescription] = useState(world.description);
  const missing = world.status === "missing";
  const allowed = world.guilds.includes(guild);
  const names = world.guilds.map((id) => guilds.find((item) => item.id === id)?.name ?? id);
  const changed = name.trim() !== world.name || description.trim() !== world.description;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (description.trim() && description.trim() !== world.description) {
      await send(COMMANDS.world.describe, world.folder, description.trim());
    }
    if (name.trim() && name.trim() !== world.name) await send(COMMANDS.world.rename, world.folder, name.trim());
  };

  const access = () => {
    if (!allowed) return send(COMMANDS.world.allow, world.folder);
    if (confirm(`Stop this server from starting ${world.name}?`)) send(COMMANDS.world.deny, world.folder);
  };

  const saved = world.modified && ` ${new Date(world.modified).toLocaleString()}`;

  return (
    <li className="card">
      <strong>
        {world.name} {world.running && "(running)"}
      </strong>
      <div className="muted">
        {world.folder} · {STATUS_TEXT[world.status]}
        {saved} · {names.length ? "Allowed in " + names.join(", ") : "Not allowed in any server"}
      </div>
      <form className="row" onSubmit={save}>
        <input aria-label={"Name of " + world.folder} value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
        <input
          className="grow"
          aria-label={"Description of " + world.folder}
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
          disabled={busy || missing || serverRunning}
          onClick={() => send(COMMANDS.server.start, world.folder)}
        >
          Start
        </button>
        {guild && (
          <button className={allowed ? "danger" : ""} disabled={busy || (missing && !allowed)} onClick={access}>
            {allowed ? "Remove from this server" : "Allow for this server"}
          </button>
        )}
      </div>
    </li>
  );
}
