import type { VersionInfo, VersionList } from "../../src/utils/web/types";
import { DataTable } from "./DataTable";
import { columnsOf } from "./table";

type VersionTableProps = {
  list?: VersionList;
  error: string;
  /** The version of the chosen world, marked in the table. */
  current?: string;
  locked: boolean;
  onUse: (version: string) => void;
};

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(0)} MB`;
const column = columnsOf<VersionInfo>();

export function VersionTable({ list, error, current, locked, onUse }: VersionTableProps) {
  if (error) {
    return (
      <p className="error" role="alert">
        Cannot load the versions: {error}
      </p>
    );
  }
  if (!list) return <p className="muted">Loading the versions</p>;

  const columns = [
    column.accessor("id", {
      header: "Version",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="font-medium">
          {row.original.id}
          {row.original.type !== "release" && <span className="muted"> ({row.original.type})</span>}
          {row.original.id === current && (
            <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-xs text-accent">In use</span>
          )}
        </span>
      ),
    }),
    column.accessor((version) => version.released?.slice(0, 10) ?? "Unknown", {
      id: "released",
      header: "Released",
      enableSorting: false,
      cell: ({ getValue }) => <span className="muted">{getValue()}</span>,
    }),
    column.accessor((version) => version.downloaded?.size ?? 0, {
      id: "downloaded",
      header: "Downloaded",
      enableSorting: false,
      cell: ({ row: { original } }) =>
        original.downloaded ? (
          <span className="text-success">
            {megabytes(original.downloaded.size)}
            {original.downloaded.java && <span className="muted"> · Java {original.downloaded.java}</span>}
          </span>
        ) : (
          <span className="muted">No</span>
        ),
    }),
    column.display({
      id: "use",
      header: () => <span className="sr-only">Use</span>,
      meta: { align: "right" },
      cell: ({ row: { original } }) => (
        <button
          disabled={locked || original.id === current}
          aria-label={`Use ${original.id}`}
          onClick={() => onUse(original.id)}
        >
          Use
        </button>
      ),
    }),
  ];

  return (
    <>
      {list.error && (
        <p className="error" role="alert">
          {list.error}. Only the downloaded versions are listed.
        </p>
      )}
      <DataTable
        label="versions"
        data={list.versions}
        columns={columns}
        rowId={(version) => version.id}
        empty="No version downloaded, and none of Mojang to list."
        pageSize={20}
        rowClassName={(version) => (version.downloaded ? "bg-success/5" : undefined)}
      />
    </>
  );
}
