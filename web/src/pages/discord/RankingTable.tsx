import { useState } from "react";
import type { Period, Rankings } from "../../../../src/utils/web/types";
import { DataTable } from "../../components/DataTable";
import { columnsOf } from "../../components/table";

type RankingTableProps = { rankings: Rankings };
type Ranked = Rankings[Period][number] & { rank: number };

const PERIODS: [Period, string][] = [
  ["week", "This week"],
  ["month", "This month"],
  ["all", "All time"],
];

const column = columnsOf<Ranked>();
const columns = [
  column.accessor("rank", { header: "#", cell: ({ getValue }) => <span className="muted">{getValue()}</span> }),
  column.accessor("name", { header: "User", enableSorting: true }),
  column.accessor("count", { header: "Times", enableSorting: true, meta: { align: "right" } }),
];

export function RankingTable({ rankings }: RankingTableProps) {
  const [period, setPeriod] = useState<Period>("all");
  const ranked = rankings[period].map((user, i) => ({ ...user, rank: i + 1 }));

  return (
    <>
      <div className="row mb-3" role="group" aria-label="Period">
        {PERIODS.map(([value, label]) => (
          <button
            key={value}
            className={value === period ? "primary" : undefined}
            aria-pressed={value === period}
            onClick={() => setPeriod(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <DataTable
        label="ranking"
        data={ranked}
        columns={columns}
        rowId={(user) => user.id}
        empty="Nobody said a tracked word."
        searchText={(user) => user.name}
        pageSize={20}
      />
    </>
  );
}
