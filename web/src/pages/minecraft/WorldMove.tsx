import { FormEvent } from "react";
import type { GuildInfo, WorldInfo } from "../../../../src/utils/web/types";
import { COMMANDS } from "../../api/commands";
import { Select } from "../../components/Select";
import { useChosen } from "../../hooks/useChosen";
import type { Send } from "../../hooks/useCommand";

type WorldMoveProps = {
  world: WorldInfo;
  guilds: GuildInfo[];
  busy: boolean;
  send: Send;
};

export function WorldMove({ world, guilds, busy, send }: WorldMoveProps) {
  const targets = guilds.filter((guild) => guild.id !== world.guild);
  const [target, choose] = useChosen(targets);
  if (!target) return null;

  const move = (event: FormEvent) => {
    event.preventDefault();
    if (confirm(`Move ${world.name} and its backups to ${target.name}?`)) {
      send(COMMANDS.world.move, world.id, target.id);
    }
  };

  return (
    <form className="row" onSubmit={move}>
      <Select
        className="grow"
        label={`Server to move ${world.id} to`}
        options={targets.map((guild) => ({ value: guild.id, label: guild.name }))}
        value={target.id}
        disabled={busy}
        onChange={choose}
      />
      <button disabled={busy}>Move</button>
    </form>
  );
}
