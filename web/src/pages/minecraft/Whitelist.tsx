import { FormEvent, useState } from "react";
import type { WhitelistInfo } from "../../../../src/utils/web/types";
import { actionsColumn } from "../../components/actionsColumn";
import { ChooseServer } from "../../components/ChooseServer";
import { COMMANDS } from "../../api/commands";
import { CommandSection } from "../../components/CommandSection";
import { DataTable } from "../../components/DataTable";
import { ErrorText } from "../../components/ErrorText";
import { columnsOf } from "../../components/table";
import { useCommand } from "../../hooks/useCommand";

type WhitelistProps = { whitelist?: WhitelistInfo; running: boolean };

const column = columnsOf<{ name: string }>();

export function Whitelist({ whitelist, running }: WhitelistProps) {
  const { result, busy, send } = useCommand();
  const [name, setName] = useState("");
  if (!whitelist) {
    return (
      <section>
        <h2>Whitelist</h2>
        <ChooseServer what="whitelist" />
      </section>
    );
  }
  const { enabled, players, error } = whitelist;
  const locked = busy || !running;

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (await send(COMMANDS.whitelist.add, name.trim())) setName("");
  };
  const turn = () => {
    if (!enabled) return send(COMMANDS.whitelist.on);
    if (confirm("Turn off the whitelist, and let everyone join?")) send(COMMANDS.whitelist.off);
  };
  const remove = (player: string) => {
    if (confirm(`Remove ${player} from the whitelist?`)) send(COMMANDS.whitelist.remove, player);
  };

  return (
    <CommandSection title="Whitelist" result={result} busy={busy} send={send}>
      <div className="row">
        <span className="grow">
          {enabled ? "On: only these players and the operators can join." : "Off: everyone can join."}
        </span>
        <button className={enabled ? "danger" : "success"} disabled={locked} onClick={turn}>
          {enabled ? "Turn off" : "Turn on"}
        </button>
      </div>
      {!running && <p className="muted">The server is stopped, start it to change the whitelist.</p>}
      <form className="row" onSubmit={add}>
        <input
          className="grow"
          aria-label="Player to add"
          placeholder="Player name in Minecraft"
          autoComplete="off"
          maxLength={16}
          required
          value={name}
          disabled={locked}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="primary" disabled={locked}>
          Add
        </button>
      </form>
      {error ? (
        <ErrorText>{error}</ErrorText>
      ) : (
        <DataTable
          label="whitelisted players"
          data={players.map((name) => ({ name }))}
          columns={[
            column.accessor("name", { header: "Player", enableSorting: true }),
            actionsColumn<{ name: string }>("Remove", (player) => (
              <button className="danger" disabled={locked} onClick={() => remove(player.name)}>
                Remove
              </button>
            )),
          ]}
          rowId={(player) => player.name}
          empty="No player in the whitelist."
          searchText={(player) => player.name}
          pageSize={20}
        />
      )}
    </CommandSection>
  );
}
