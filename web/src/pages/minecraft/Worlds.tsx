import { useState } from "react";
import type { GuildInfo, WorldInfo, WorldStatus } from "../../../../src/utils/web/types";
import { actionsColumn } from "../../components/actionsColumn";
import { Badge } from "../../components/Badge";
import { COMMANDS } from "../../api/commands";
import { CommandSection } from "../../components/CommandSection";
import { DataTable } from "../../components/DataTable";
import { ErrorText } from "../../components/ErrorText";
import { columnsOf } from "../../components/table";
import { useCommand } from "../../hooks/useCommand";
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
          {original.running && <Badge tone="success">Running</Badge>}
          <div className="muted text-sm">{original.description || original.folder}</div>
          {original.fileError && (
            <ErrorText className="text-sm">Broken bot-world.json: {original.fileError}</ErrorText>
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
    actionsColumn<WorldInfo>("Actions", ({ id, status }) => (
      <>
        <button className="success" disabled={busy || serverRunning} onClick={() => send(COMMANDS.server.start, id)}>
          Start
        </button>
        <button disabled={busy || status !== "ready"} onClick={() => send(COMMANDS.world.backup, id)}>
          Back up
        </button>
        <button aria-expanded={open === id} onClick={() => setOpen(open === id ? "" : id)}>
          {open === id ? "Close" : "Manage"}
        </button>
      </>
    )),
  ];

  return (
    <CommandSection title="Worlds" result={result} busy={busy} send={send}>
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
    </CommandSection>
  );
}
