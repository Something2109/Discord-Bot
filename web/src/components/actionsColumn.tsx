import type { RowData } from "@tanstack/react-table";
import type { ReactNode } from "react";
import { columnsOf } from "./table";

/** The last column of a table, with the buttons of each row. Its name is only read by screen readers. */
export const actionsColumn = <Row extends RowData>(name: string, buttons: (row: Row) => ReactNode) =>
  columnsOf<Row>().display({
    id: "actions",
    header: () => <span className="sr-only">{name}</span>,
    meta: { align: "right" },
    cell: ({ row }) => <div className="row flex-nowrap justify-end">{buttons(row.original)}</div>,
  });
