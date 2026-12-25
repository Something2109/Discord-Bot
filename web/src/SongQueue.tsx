import type { SongInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { DataTable } from "./DataTable";
import { duration } from "./song";
import { SongArt } from "./SongArt";
import { columnsOf } from "./table";
import type { Send } from "./useCommand";

type SongQueueProps = { songs: SongInfo[]; busy: boolean; send: Send };
type Queued = SongInfo & { position: number };

const column = columnsOf<Queued>();

export function SongQueue({ songs, busy, send }: SongQueueProps) {
  // The commands take the position in the queue, not the row of a page
  const queued = songs.map((song, i) => ({ ...song, position: i + 1 }));
  const total = songs.reduce((sum, song) => sum + (song.length ?? 0), 0);

  const remove = ({ position, title }: Queued) => {
    if (confirm(`Remove ${title} from the queue?`)) send(COMMANDS.music.remove, String(position));
  };

  const columns = [
    column.accessor("position", { header: "#", cell: ({ getValue }) => <span className="muted">{getValue()}</span> }),
    column.accessor("title", {
      header: "Song",
      cell: ({ row: { original } }) => (
        <div className="flex items-center gap-3">
          <SongArt url={original.url} />
          <a className="min-w-0 text-text [overflow-wrap:anywhere]" href={original.url} target="_blank" rel="noreferrer">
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
    column.display({
      id: "remove",
      header: () => <span className="sr-only">Remove</span>,
      meta: { align: "right" },
      cell: ({ row: { original } }) => (
        <button
          className="danger"
          aria-label={`Remove ${original.title}`}
          disabled={busy}
          onClick={() => remove(original)}
        >
          ✕
        </button>
      ),
    }),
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
        // Two songs of the queue can be the same link
        rowId={(song) => String(song.position)}
        empty="The queue is empty."
        searchText={(song) => song.title}
        pageSize={20}
      />
    </>
  );
}
