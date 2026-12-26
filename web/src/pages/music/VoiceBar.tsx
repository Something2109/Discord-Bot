import type { VoiceChannelInfo } from "../../../../src/utils/web/types";
import { COMMANDS } from "../../api/commands";
import { Select } from "../../components/Select";
import { useChosen } from "../../hooks/useChosen";
import type { Send } from "../../hooks/useCommand";

type VoiceBarProps = {
  current?: string;
  connected: boolean;
  channels: VoiceChannelInfo[];
  busy: boolean;
  send: Send;
};

export function VoiceBar({ current, connected, channels, busy, send }: VoiceBarProps) {
  const [target, choose] = useChosen(channels);

  const leave = () => {
    if (confirm("Leave the voice channel and clear the queue?")) send(COMMANDS.music.leave);
  };

  return (
    <div className="row">
      <span className="grow">{connected ? `In ${current ?? "a voice channel"}` : "Not in a voice channel"}</span>
      {target ? (
        <>
          <Select
            label="Voice channel"
            options={channels.map(({ id, name, members }) => ({ value: id, label: `${name} (${members.length})` }))}
            value={target.id}
            disabled={busy}
            onChange={choose}
          />
          <button disabled={busy} onClick={() => send(COMMANDS.music.join, target.id)}>
            Join
          </button>
        </>
      ) : (
        <span className="muted">Nobody is in a voice channel.</span>
      )}
      {connected && (
        <button className="danger" disabled={busy} onClick={leave}>
          Leave
        </button>
      )}
    </div>
  );
}
