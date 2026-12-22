import { FormEvent, useEffect } from "react";
import type { GuildInfo, MusicInfo, PanelResult } from "../../src/utils/web/types";
import { useCommand } from "./api";
import { Field, Result } from "./Result";

export function Minecraft({ state }: { state: PanelResult }) {
  const { result, setResult, busy, send } = useCommand();
  // The reply of a button stays until the server changes
  const text = JSON.stringify(state);
  useEffect(() => setResult(undefined), [text, setResult]);

  return (
    <section>
      <h2>Minecraft server</h2>
      <Result result={result ?? state} busy={busy} onCommand={send} />
    </section>
  );
}

export function Music({ music, guild }: { music?: MusicInfo; guild: string }) {
  const { result, busy, send } = useCommand();

  const body = () => {
    if (!guild) return <p className="muted">Choose a server.</p>;
    if (!music) return <p className="muted">Nothing played in this server since the bot started.</p>;

    const buttons = [
      music.paused ? ["▶ Resume", "music unpause"] : ["⏸ Pause", "music pause"],
      ["⏭ Skip", "music skip"],
      ["⏹ Stop", "music stop", "danger"],
      music.looping ? ["🔁 Loop on", "music unloop", "primary"] : ["🔁 Loop off", "music loop"],
      ["📃 Queue", "music list"],
    ];
    return (
      <>
        <dl className="fields">
          <Field name="Voice" value={music.connected ? "Connected" : "Not connected"} />
          <Field name={music.paused ? "Paused" : "Playing"} value={music.playing?.title ?? "Nothing"} />
          <Field name="Loop" value={music.looping ? "On" : "Off"} />
          <Field name="Queue" value={music.queueLength + " songs"} />
          <Field name="Updates sent to" value={music.updatesChannel ? "#" + music.updatesChannel : "No channel"} />
        </dl>
        <ul>
          {music.queue.map((song, i) => (
            <li key={i}>{song.title}</li>
          ))}
        </ul>
        <div className="row">
          {buttons.map(([label, line, style]) => (
            <button key={line} className={style} disabled={busy || (!music.playing && line !== "music list")} onClick={() => send(line)}>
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

export function Discord({ guilds }: { guilds: GuildInfo[] }) {
  return (
    <section>
      <h2>Discord</h2>
      {guilds.map((guild) => (
        <div key={guild.id}>
          <p>
            <span className="guild">
              {guild.icon && <img src={guild.icon} alt="" />}
              <strong>{guild.name}</strong>
              <span className="muted">{guild.memberCount} members</span>
            </span>
          </p>
          {guild.voice.length ? (
            <ul>
              {guild.voice.map((channel) => (
                <li key={channel.name}>
                  🔊 {channel.name}: {channel.members.join(", ")}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nobody in voice</p>
          )}
        </div>
      ))}
    </section>
  );
}

export function CommandBox() {
  const { result, busy, send } = useCommand();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const line = String(new FormData(event.currentTarget).get("line")).trim();
    if (line) send(line);
  };

  return (
    <section>
      <h2>Command</h2>
      <form className="row" onSubmit={submit}>
        <input className="grow" name="line" placeholder="Like: world list, mc-version current, music list" autoComplete="off" />
        <button disabled={busy}>Run</button>
      </form>
      <Result result={result} busy={busy} onCommand={send} />
    </section>
  );
}
