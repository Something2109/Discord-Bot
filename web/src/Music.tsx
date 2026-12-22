import type { MusicInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { Field } from "./Field";
import { Result } from "./Result";
import { useCommand } from "./useCommand";

type MusicProps = { music?: MusicInfo; guild: string };

function buttonsOf({ paused, looping }: MusicInfo) {
  const { music } = COMMANDS;
  return [
    paused ? { label: "▶ Resume", line: music.resume } : { label: "⏸ Pause", line: music.pause },
    { label: "⏭ Skip", line: music.skip },
    { label: "⏹ Stop", line: music.stop, style: "danger" },
    looping
      ? { label: "🔁 Loop on", line: music.unloop, style: "primary" }
      : { label: "🔁 Loop off", line: music.loop },
    { label: "📃 Queue", line: music.list },
  ];
}

export function Music({ music, guild }: MusicProps) {
  const { result, busy, send } = useCommand();

  const press = (line: string) => {
    if (line === COMMANDS.music.stop && !confirm("Stop the music and clear the queue?")) return;
    send(line);
  };

  const body = () => {
    if (!guild) return <p className="muted">Choose a server.</p>;
    if (!music) return <p className="muted">Nothing played in this server since the bot started.</p>;

    return (
      <>
        <dl className="fields">
          <Field name="Voice" value={music.connected ? "Connected" : "Not connected"} />
          <Field name={music.paused ? "Paused" : "Playing"} value={music.playing?.title ?? "Nothing"} />
          <Field name="Loop" value={music.looping ? "On" : "Off"} />
          <Field name="Queue" value={music.queueLength + " songs"} />
          <Field name="Updates sent to" value={music.updatesChannel ? "#" + music.updatesChannel : "No channel"} />
        </dl>
        {music.queue.length ? (
          <ul>
            {music.queue.map((song, i) => (
              <li key={i}>{song.title}</li>
            ))}
          </ul>
        ) : (
          <p className="muted">The queue is empty.</p>
        )}
        <div className="row">
          {buttonsOf(music).map(({ label, line, style }) => (
            <button
              key={line}
              className={style}
              disabled={busy || (!music.playing && line !== COMMANDS.music.list)}
              onClick={() => press(line)}
            >
              {label}
            </button>
          ))}
        </div>
      </>
    );
  };

  return (
    <section>
      <h2>Music</h2>
      {body()}
      <Result result={result} busy={busy} onCommand={send} />
    </section>
  );
}
