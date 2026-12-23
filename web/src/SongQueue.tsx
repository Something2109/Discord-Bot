import { useState } from "react";
import type { SongInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { duration } from "./song";
import { SongArt } from "./SongArt";
import type { Send } from "./useCommand";

const PAGE_SIZE = 20;

type SongQueueProps = { songs: SongInfo[]; busy: boolean; send: Send };

export function SongQueue({ songs, busy, send }: SongQueueProps) {
  const [wanted, setWanted] = useState(0);
  if (!songs.length) return <p className="muted">The queue is empty.</p>;

  // The queue gets shorter while songs play, so the page may be gone
  const pages = Math.ceil(songs.length / PAGE_SIZE);
  const page = Math.min(wanted, pages - 1);
  const start = page * PAGE_SIZE;
  const shown = songs.slice(start, start + PAGE_SIZE);
  const total = songs.reduce((sum, song) => sum + (song.length ?? 0), 0);

  const remove = (position: number, title: string) => {
    if (confirm(`Remove ${title} from the queue?`)) send(COMMANDS.music.remove, String(position));
  };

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
      <ol className="songs" start={start + 1}>
        {shown.map((song, i) => (
          <li key={start + i}>
            <span className="muted number">{start + i + 1}</span>
            <SongArt url={song.url} />
            <a className="title" href={song.url} target="_blank" rel="noreferrer">
              {song.title}
            </a>
            <span className="muted">{duration(song.length)}</span>
            <button
              className="danger"
              aria-label={`Remove ${song.title}`}
              disabled={busy}
              onClick={() => remove(start + i + 1, song.title)}
            >
              ✕
            </button>
          </li>
        ))}
      </ol>
      {pages > 1 && (
        <div className="row">
          <button disabled={page === 0} onClick={() => setWanted(page - 1)}>
            Previous
          </button>
          <span>
            Page {page + 1} of {pages}
          </span>
          <button disabled={page === pages - 1} onClick={() => setWanted(page + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  );
}
