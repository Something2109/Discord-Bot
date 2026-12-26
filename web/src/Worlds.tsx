import { useState } from "react";
import type { GuildInfo, WorldInfo, WorldStatus } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { DataTable } from "./DataTable";
import { Result } from "./Result";
import { columnsOf } from "./table";
import { useCommand } from "./useCommand";
import { WorldDetails } from "./WorldDetails";

type WorldsProps = {
  worlds: WorldInfo[];
  guilds: GuildInfo[];
  serverRunning: boolean;
};

const STATUS_TEXT: Record<WorldStatus, string> = {
  ready: "Saved",
  new: "New, generated on the first start",
};
const column = columnsOf<WorldInfo>();

export function Worlds({ worlds, guilds, serverRunning }: WorldsProps) {
  const { result, busy, send, sendAll } = useCommand();
  const [open, setOpen] = useState("");
  const serverName = (id?: string) => (id ? (guilds.find((item) => item.id === id)?.name ?? id) : "Not in a server");

  const columns = [
    column.accessor("name", {
      header: "World",
      enableSorting: true,
      cell: ({ row: { original } }) => (
        <div>
          <strong>{original.name}</strong>
          {original.running && (
            <span className="ml-2 rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">Running</span>
          )}
          <div className="muted text-sm">{original.description || original.folder}</div>
          {original.fileError && (
            <p className="error text-sm" role="alert">
              Broken bot-world.json: {original.fileError}
            </p>
          )}
        </div>
      ),
    }),
    column.accessor((world) => serverName(world.guild), { id: "server", header: "Server", enableSorting: true }),
    column.accessor((world) => world.version ?? "", {
      id: "version",
      header: "Version",
      enableSorting: true,
      cell: ({ getValue }) => getValue() || <span className="muted">At its first start</span>,
    }),
    column.accessor((world) => world.modified ?? "", {
      id: "saved",
      header: "Saved",
      enableSorting: true,
      cell: ({ row: { original } }) => (
        <span className="muted text-sm">
          {original.modified ? new Date(original.modified).toLocaleString() : STATUS_TEXT[original.status]}
        </span>
      ),
    }),
    column.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      meta: { align: "right" },
      cell: ({ row: { original } }) => (
        <div className="row flex-nowrap justify-end">
          <button
            className="success"
            disabled={busy || serverRunning}
            onClick={() => send(COMMANDS.server.start, original.id)}
          >
            Start
          </button>
          <button
            disabled={busy || original.status !== "ready"}
            onClick={() => send(COMMANDS.world.backup, original.id)}
          >
            Back up
          </button>
          <button
            aria-expanded={open === original.id}
            onClick={() => setOpen(open === original.id ? "" : original.id)}
          >
            {open === original.id ? "Close" : "Manage"}
          </button>
        </div>
      ),
    }),
  ];

  return (
    <section>
      <h2>Worlds</h2>
      <p className="muted text-sm">Worlds are created and deleted from the bot console.</p>
      <DataTable
        label="worlds"
        data={worlds}
        columns={columns}
        rowId={(world) => world.id}
        empty="No world."
        searchText={(world) => `${world.name} ${world.description} ${world.folder}`}
        detail={(world) =>
          world.id === open && (
            <WorldDetails
              // Drawn again when the world changed on the bot
              key={`${world.name}/${world.description}`}
              world={world}
              guilds={guilds}
              busy={busy}
              send={send}
              sendAll={sendAll}
            />
          )
        }
      />
      <Result result={result} busy={busy} onCommand={send} />
    </section>
  );
}
