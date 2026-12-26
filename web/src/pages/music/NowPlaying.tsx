import type { MusicInfo } from "../../../../src/utils/web/types";
import { COMMANDS } from "../../api/commands";
import { SeekBar } from "./SeekBar";
import { SongArt } from "./SongArt";
import type { Send } from "../../hooks/useCommand";

type NowPlayingProps = { music: MusicInfo; busy: boolean; send: Send };

export function NowPlaying({ music, busy, send }: NowPlayingProps) {
  const { playing, paused, looping } = music;
  if (!playing) return <p className="muted">Nothing is playing.</p>;

  const stop = () => {
    if (confirm("Stop the music and clear the queue?")) send(COMMANDS.music.stop);
  };

  return (
    <div className="playing">
      <SongArt song={playing} />
      <div className="grow">
        <div className="muted">{paused ? "Paused" : "Now playing"}</div>
        <a href={playing.url} target="_blank" rel="noreferrer">
          {playing.title}
        </a>
        <SeekBar position={music.position} length={playing.length} busy={busy} send={send} />
        <div className="row">
          <button disabled={busy} onClick={() => send(paused ? COMMANDS.music.resume : COMMANDS.music.pause)}>
            {paused ? "▶ Resume" : "⏸ Pause"}
          </button>
          <button disabled={busy} onClick={() => send(COMMANDS.music.skip)}>
            ⏭ Skip
          </button>
          <button className="danger" disabled={busy} onClick={stop}>
            ⏹ Stop
          </button>
          <button
            aria-pressed={looping}
            className={looping ? "success" : undefined}
            disabled={busy}
            onClick={() => send(looping ? COMMANDS.music.unloop : COMMANDS.music.loop)}
          >
            🔁 {looping ? "Loop on" : "Loop off"}
          </button>
        </div>
      </div>
    </div>
  );
}
