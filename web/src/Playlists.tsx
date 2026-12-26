import { FormEvent } from "react";
import type { PlaylistInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { DataTable } from "./DataTable";
import { duration } from "./song";
import { columnsOf } from "./table";
import type { Send } from "./useCommand";

type PlaylistsProps = { playlists: PlaylistInfo[]; busy: boolean; send: Send };

const column = columnsOf<PlaylistInfo>();

export function Playlists({ playlists, busy, send }: PlaylistsProps) {
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name")).trim();
    const replace = data.has("replace");
    if (replace && !confirm(`Replace the playlist ${name} if it exists?`)) return;
    send(COMMANDS.playlist.save, name, String(data.get("link")).trim(), String(replace));
  };
  const remove = (name: string) => {
    if (confirm(`Remove the playlist ${name}?`)) send(COMMANDS.playlist.remove, name);
  };

  return (
    <>
      <h3>Playlists</h3>
      <form className="row mb-3" onSubmit={save}>
        <input
          name="name"
          aria-label="Playlist name"
          placeholder="Name"
          autoComplete="off"
          maxLength={50}
          required
          disabled={busy}
        />
        <input
          className="grow"
          name="link"
          aria-label="Playlist link"
          placeholder="YouTube, SoundCloud or .mp3 link, or empty to save the queue"
          autoComplete="off"
          maxLength={300}
          disabled={busy}
        />
        <label>
          <input type="checkbox" name="replace" disabled={busy} /> Replace
        </label>
        <button className="primary" disabled={busy}>
          Save
        </button>
      </form>
      <DataTable
        label="playlists"
        data={playlists}
        columns={[
          column.accessor("name", { header: "Name", enableSorting: true }),
          column.accessor("count", { header: "Songs", enableSorting: true, meta: { align: "right" } }),
          column.accessor("length", {
            header: "Length",
            enableSorting: true,
            meta: { align: "right" },
            cell: ({ getValue }) => <span className="muted tabular-nums">{duration(getValue())}</span>,
          }),
          column.display({
            id: "actions",
            header: () => <span className="sr-only">Actions</span>,
            meta: { align: "right" },
            cell: ({ row: { original } }) => (
              <div className="row flex-nowrap justify-end">
                <button disabled={busy} onClick={() => send(COMMANDS.playlist.play, original.name)}>
                  Play
                </button>
                <button className="danger" disabled={busy} onClick={() => remove(original.name)}>
                  Remove
                </button>
              </div>
            ),
          }),
        ]}
        rowId={(playlist) => playlist.name}
        empty="No playlist saved."
        searchText={(playlist) => playlist.name}
        pageSize={10}
      />
    </>
  );
}
