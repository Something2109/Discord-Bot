import { ColumnDef, RowData, useTable } from "@tanstack/react-table";
import { Fragment, ReactNode, useEffect, useRef, useState } from "react";
import { Features, features } from "./table";
import { useFitRows } from "../hooks/useFitRows";

/**
 * Calls the content of a cell or header, where FlexRender would make it a component: the columns are made again on each
 * render, so FlexRender would mount each cell again every 5 seconds and lose what is typed in it.
 */
const draw = <Context,>(content: unknown, context: Context) =>
  (typeof content === "function" ? content(context) : content) as ReactNode;

const SORTED = { asc: " ▲", desc: " ▼" } as const;
const HEADER_BUTTON = "border-0 bg-transparent p-0 text-xs font-semibold tracking-wide text-muted uppercase";

type DataTableProps<Row extends RowData> = {
  /** Read by screen readers, and in the name of the search box. */
  label: string;
  data: Row[];
  columns: ColumnDef<Features, Row, any>[];
  rowId: (row: Row) => string;
  /** Shown when there is no row at all. */
  empty: ReactNode;
  /** The text of a row a search looks in; no search box without it. */
  searchText?: (row: Row) => string;
  /** Rows a page on a phone; elsewhere as many as fit the screen. All on one page when not given. */
  pageSize?: number;
  rowClassName?: (row: Row) => string | undefined;
  /** Shown under a row across the table, like a form to change it. */
  detail?: (row: Row) => ReactNode;
};

/** The table of the panel: sorted by a click on a header, searched and in pages. */
export function DataTable<Row extends RowData>({
  label,
  data,
  columns,
  rowId,
  empty,
  searchText,
  pageSize,
  rowClassName,
  detail,
}: DataTableProps<Row>) {
  const [search, setSearch] = useState("");
  const body = useRef<HTMLTableSectionElement>(null);
  const fit = useFitRows(body, pageSize ?? 0);
  const rows = pageSize ? fit : Number.MAX_SAFE_INTEGER;
  const words = search.trim().toLowerCase();
  const found = searchText && words ? data.filter((row) => searchText(row).toLowerCase().includes(words)) : data;

  const table = useTable({
    features,
    data: found,
    columns,
    getRowId: rowId,
    defaultColumn: { enableSorting: false },
    // The state loads again every 5 seconds, which must not send the reader back to the first page
    autoResetPageIndex: false,
    initialState: { pagination: { pageIndex: 0, pageSize: rows } },
  });

  useEffect(() => {
    if (table.state.pagination.pageSize !== rows) table.setPageSize(rows);
  }, [rows, table]);

  const pages = Math.max(1, table.getPageCount());
  const page = table.state.pagination.pageIndex;
  // The list gets shorter, like a queue while songs play, so the page may be gone
  useEffect(() => {
    if (page >= pages) table.setPageIndex(pages - 1);
  }, [page, pages, table]);

  if (data.length === 0) return <p className="muted">{empty}</p>;
  const shown = table.getRowModel().rows;

  return (
    <div className="flex flex-1 flex-col">
      {searchText && (
        <input
          className="mb-3 w-full sm:w-72"
          type="search"
          aria-label={`Search the ${label}`}
          placeholder="Search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            table.setPageIndex(0);
          }}
        />
      )}
      <div className="overflow-hidden rounded-lg border border-line">
        <table aria-label={label}>
          <thead className="bg-raised text-left text-xs tracking-wide text-muted uppercase max-[520px]:hidden">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  const right = header.column.columnDef.meta?.align === "right";
                  return (
                    <th
                      key={header.id}
                      className={"px-3 py-2 font-semibold whitespace-nowrap " + (right ? "text-right" : "")}
                      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                    >
                      {header.column.getCanSort() ? (
                        <button className={HEADER_BUTTON} onClick={header.column.getToggleSortingHandler()}>
                          {draw(header.column.columnDef.header, header.getContext())}
                          <span aria-hidden="true">{sorted ? SORTED[sorted] : " ↕"}</span>
                        </button>
                      ) : (
                        draw(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody ref={body}>
            {shown.map((row) => {
              const more = detail?.(row.original);
              return (
                <Fragment key={row.id}>
                  <tr className={rowClassName?.(row.original)}>
                    {row.getAllCells().map((cell) => {
                      const header = cell.column.columnDef.header;
                      const right = cell.column.columnDef.meta?.align === "right";
                      return (
                        <td
                          key={cell.id}
                          className={"px-3 " + (right ? "text-right" : "")}
                          data-label={typeof header === "string" ? header : undefined}
                        >
                          {draw(cell.column.columnDef.cell ?? cell.getValue(), cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                  {more && (
                    <tr className="bg-bg/40">
                      <td className="px-3 py-3" colSpan={row.getAllCells().length}>
                        {more}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 && <p className="muted px-3 py-3">Nothing matches the search.</p>}
      </div>
      {pages > 1 && (
        <div className="row mt-auto justify-end pt-3 text-sm">
          <span className="muted">
            Page {page + 1} of {pages}
          </span>
          <button disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>
            Previous
          </button>
          <button disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}
