import { FormEvent, useState } from "react";
import type { GuildInfo, WorldInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";

type WorldMoveProps = {
  world: WorldInfo;
  guilds: GuildInfo[];
  busy: boolean;
  send: Send;
};

export function WorldMove({ world, guilds, busy, send }: WorldMoveProps) {
  const [chosen, setChosen] = useState("");
  const targets = guilds.filter((guild) => guild.id !== world.guild);
  // The first until another is chosen, or once the chosen one is gone
  const target = targets.find((guild) => guild.id === chosen) ?? targets[0];
  if (!target) return null;

  const move = (event: FormEvent) => {
    event.preventDefault();
    if (confirm(`Move ${world.name} and its backups to ${target.name}?`)) {
      send(COMMANDS.world.move, world.id, target.id);
    }
  };

  return (
    <form className="row" onSubmit={move}>
      <select
        className="grow"
        aria-label={"Server to move " + world.id + " to"}
        value={target.id}
        disabled={busy}
        onChange={(e) => setChosen(e.target.value)}
      >
        {targets.map((guild) => (
          <option key={guild.id} value={guild.id}>
            {guild.name}
          </option>
        ))}
      </select>
      <button disabled={busy}>Move</button>
    </form>
  );
}
