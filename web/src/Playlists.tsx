import { FormEvent } from "react";
import type { PlaylistInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { duration } from "./song";
import type { Send } from "./useCommand";

type PlaylistsProps = { playlists: PlaylistInfo[]; busy: boolean; send: Send };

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
      <form className="row" onSubmit={save}>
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
          placeholder="YouTube or SoundCloud link, or empty to save the queue"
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
      {playlists.length === 0 && <p className="muted">No playlist saved.</p>}
      <ul className="songs">
        {playlists.map(({ name, count, length }) => (
          <li key={name}>
            <span className="title">{name}</span>
            <span className="muted">
              {count} songs {duration(length) && "· " + duration(length)}
            </span>
            <button aria-label={`Play ${name}`} disabled={busy} onClick={() => send(COMMANDS.playlist.play, name)}>
              Play
            </button>
            <button
              className="danger"
              aria-label={`Remove ${name}`}
              disabled={busy}
              onClick={() => remove(name)}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
