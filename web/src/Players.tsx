import type { PlayerStats } from "../../src/utils/web/types";
import { DataTable } from "./DataTable";
import { playTime } from "./playTime";
import { columnsOf } from "./table";

type PlayersProps = { players?: PlayerStats[] };

const column = columnsOf<PlayerStats>();
const times = { enableSorting: true, meta: { align: "right" } } as const;
const columns = [
  column.accessor("player", {
    header: "Player",
    enableSorting: true,
    cell: ({ row: { original } }) => (
      <span>
        <strong>{original.player}</strong>
        {original.online && (
          <span className="ml-2 rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">Playing</span>
        )}
      </span>
    ),
  }),
  column.accessor("week", { header: "This week", ...times, cell: ({ getValue }) => playTime(getValue()) }),
  column.accessor("month", { header: "This month", ...times, cell: ({ getValue }) => playTime(getValue()) }),
  column.accessor("all", { header: "All time", ...times, cell: ({ getValue }) => playTime(getValue()) }),
  column.accessor((item) => item.deaths.all, { id: "deaths", header: "Deaths", ...times }),
  column.accessor("lastOnline", {
    header: "Last online",
    ...times,
    cell: ({ row: { original } }) => (
      <span className="muted text-sm">
        {original.online ? "Now" : new Date(original.lastOnline).toLocaleString()}
      </span>
    ),
  }),
];

export function Players({ players }: PlayersProps) {
  return (
    <section>
      <h2>Players</h2>
      {players ? (
        <DataTable
          label="players"
          data={players}
          columns={columns}
          rowId={(item) => item.player}
          empty="Nobody has played in the worlds of this server yet."
          searchText={(item) => item.player}
          pageSize={20}
        />
      ) : (
        <p className="muted">Choose a server to see its players.</p>
      )}
    </section>
  );
}
