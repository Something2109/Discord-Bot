import { FormEvent } from "react";
import type { MusicInfo, VoiceChannelInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { NowPlaying } from "./NowPlaying";
import { Result } from "./Result";
import { SongQueue } from "./SongQueue";
import { useCommand } from "./useCommand";
import { VoiceBar } from "./VoiceBar";

type MusicProps = { music?: MusicInfo; guild: string; channels: VoiceChannelInfo[] };

export function Music({ music, guild, channels }: MusicProps) {
  const { result, busy, send } = useCommand();

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const song = String(new FormData(form).get("song")).trim();
    if (!song) return;
    await send(COMMANDS.music.add, song);
    form.reset();
  };

  // The queue is listed above, so only the sentence of the reply is shown
  const reply = typeof result === "object" ? result.description : result;

  const body = () => {
    if (!guild) return <p className="muted">Choose a server.</p>;

    return (
      <>
        <VoiceBar
          current={music?.voiceChannel}
          connected={music?.connected ?? false}
          channels={channels}
          busy={busy}
          send={send}
        />
        <form className="row" onSubmit={add}>
          <input
            className="grow"
            name="song"
            aria-label="Song"
            placeholder="YouTube link, playlist or keywords"
            autoComplete="off"
            maxLength={300}
            disabled={busy}
          />
          <button className="primary" disabled={busy}>
            Add
          </button>
        </form>
        {music ? (
          <>
            <NowPlaying music={music} busy={busy} send={send} />
            <SongQueue songs={music.queue} busy={busy} send={send} />
            {music.updatesChannel && <p className="muted">Updates are sent to #{music.updatesChannel}</p>}
          </>
        ) : (
          <p className="muted">Nothing played in this server since the bot started.</p>
        )}
      </>
    );
  };

  return (
    <section>
      <h2>Music</h2>
      {body()}
      <Result result={reply} busy={busy} onCommand={send} />
    </section>
  );
}
