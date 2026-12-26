import type { MusicInfo } from "../../../../src/utils/web/types";
import { actionsColumn } from "../../components/actionsColumn";
import { COMMANDS } from "../../api/commands";
import { DataTable } from "../../components/DataTable";
import { duration } from "./song";
import { SongArt } from "./SongArt";
import { columnsOf } from "../../components/table";
import type { Send } from "../../hooks/useCommand";

type SongQueueProps = { songs: MusicInfo["queue"]; busy: boolean; send: Send };
type Queued = MusicInfo["queue"][number] & { position: number };

const column = columnsOf<Queued>();

export function SongQueue({ songs, busy, send }: SongQueueProps) {
  const queued = songs.map((song, i) => ({ ...song, position: i + 1 }));
  const total = songs.reduce((sum, song) => sum + (song.length ?? 0), 0);

  const remove = ({ id, title }: Queued) => {
    if (confirm(`Remove ${title} from the queue?`)) send(COMMANDS.music.remove, `#${id}`);
  };

  const columns = [
    column.accessor("position", { header: "#", cell: ({ getValue }) => <span className="muted">{getValue()}</span> }),
    column.accessor("title", {
      header: "Song",
      cell: ({ row: { original } }) => (
        <div className="flex items-center gap-3">
          <SongArt song={original} />
          <a
            className="min-w-0 text-text [overflow-wrap:anywhere]"
            href={original.url}
            target="_blank"
            rel="noreferrer"
          >
            {original.title}
          </a>
        </div>
      ),
    }),
    column.accessor((song) => duration(song.length), {
      id: "length",
      header: "Length",
      meta: { align: "right" },
      cell: ({ getValue }) => <span className="muted tabular-nums">{getValue()}</span>,
    }),
    actionsColumn<Queued>("Remove", (song) => (
      <button className="danger" aria-label={`Remove ${song.title}`} disabled={busy} onClick={() => remove(song)}>
        ✕
      </button>
    )),
  ];

  return (
    <>
      <div className="row">
        <h3 className="grow">
          Queue <span className="muted">· {songs.length} songs {duration(total) && "· " + duration(total)}</span>
        </h3>
        <button disabled={busy || songs.length < 2} onClick={() => send(COMMANDS.music.shuffle)}>
          🔀 Shuffle
        </button>
      </div>
      <DataTable
        label="queue"
        data={queued}
        columns={columns}
        rowId={(song) => String(song.id)}
        empty="The queue is empty."
        searchText={(song) => song.title}
        pageSize={20}
      />
    </>
  );
}
