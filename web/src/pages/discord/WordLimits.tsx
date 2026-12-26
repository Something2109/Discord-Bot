import { FormEvent, useState } from "react";
import type { Target, WordsInfo } from "../../../../src/utils/web/types";
import { actionsColumn } from "../../components/actionsColumn";
import { COMMANDS } from "../../api/commands";
import { DataTable } from "../../components/DataTable";
import { Result } from "../../components/Result";
import { Select } from "../../components/Select";
import { columnsOf } from "../../components/table";
import { useCommand } from "../../hooks/useCommand";

type WordLimitsProps = Pick<WordsInfo, "cooldown" | "exempt" | "exemptable">;

const column = columnsOf<Target>();

export function WordLimits({ cooldown, exempt, exemptable }: WordLimitsProps) {
  const { result, busy, send } = useCommand();
  const [seconds, setSeconds] = useState("");
  const [target, setTarget] = useState("");

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (await send(COMMANDS.wordLimits.cooldown, seconds)) setSeconds("");
  };
  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (await send(COMMANDS.wordLimits.exempt, target)) setTarget("");
  };
  const remove = ({ id, name }: Target) => {
    if (confirm(`Count ${name} again?`)) send(COMMANDS.wordLimits.count, id);
  };

  const columns = [
    column.accessor("name", {
      header: "Name",
      enableSorting: true,
      cell: ({ row: { original } }) => (
        <span>
          {original.name}
          {original.deleted && <span className="muted"> (deleted from the server)</span>}
        </span>
      ),
    }),
    column.accessor("kind", {
      header: "Kind",
      enableSorting: true,
      cell: ({ getValue }) => <span className="muted">{getValue() === "role" ? "Role" : "Channel"}</span>,
    }),
    actionsColumn<Target>("Count again", (item) => (
      <button className="danger" disabled={busy} onClick={() => remove(item)}>
        Count again
      </button>
    )),
  ];

  return (
    <>
      <h3>Cooldown</h3>
      <p className="muted">
        {cooldown > 0
          ? `After an answer, the bot is silent for ${cooldown} seconds; each word of a user counts once meanwhile.`
          : "Off: every time counts and is answered."}
      </p>
      <form className="row" onSubmit={save}>
        <input
          className="grow"
          type="number"
          aria-label="Cooldown in seconds"
          placeholder="Seconds, 0 for off"
          min={0}
          max={86400}
          step={1}
          required
          value={seconds}
          disabled={busy}
          onChange={(e) => setSeconds(e.target.value)}
        />
        <button className="primary" disabled={busy}>
          Save
        </button>
      </form>
      <h3>Not counted</h3>
      <DataTable
        label="channels and roles not counted"
        data={exempt}
        columns={columns}
        rowId={(item) => item.kind + item.id}
        empty="Every channel and role is counted."
      />
      <form className="row mt-3" onSubmit={add}>
        <Select
          className="grow"
          label="Channel or role not to count"
          none="Channel or role"
          options={exemptable.map((item) => ({ value: item.id, label: item.name }))}
          required
          value={target}
          disabled={busy}
          onChange={setTarget}
        />
        <button className="primary" disabled={busy}>
          Stop counting
        </button>
      </form>
      <Result result={result} busy={busy} onCommand={send} />
    </>
  );
}
