import { FormEvent } from "react";
import type { MusicInfo, PlaylistInfo, VoiceChannelInfo } from "../../../../src/utils/web/types";
import { ChooseServer } from "../../components/ChooseServer";
import { COMMANDS } from "../../api/commands";
import { CommandSection } from "../../components/CommandSection";
import { NowPlaying } from "./NowPlaying";
import { Playlists } from "./Playlists";
import { SongQueue } from "./SongQueue";
import { useCommand } from "../../hooks/useCommand";
import { VoiceBar } from "./VoiceBar";

type MusicProps = {
  music?: MusicInfo;
  playlists: PlaylistInfo[];
  guild: string;
  channels: VoiceChannelInfo[];
};

export function Music({ music, playlists, guild, channels }: MusicProps) {
  const { result, busy, send } = useCommand();

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const song = String(new FormData(form).get("song")).trim();
    if (!song) return;
    if (await send(COMMANDS.music.add, song)) form.reset();
  };

  // The queue is listed above, so only the sentence of the reply is shown
  const reply = typeof result === "object" ? result.description : result;

  const body = () => {
    if (!guild) return <ChooseServer what="music" />;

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
            placeholder="YouTube, SoundCloud or .mp3 link, or keywords"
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
        <Playlists playlists={playlists} busy={busy} send={send} />
      </>
    );
  };

  return (
    <CommandSection title="Music" result={reply} busy={busy} send={send}>
      {body()}
    </CommandSection>
  );
}
