import { useState } from "react";
import type { VoiceChannelInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";

type VoiceBarProps = {
  current?: string;
  connected: boolean;
  channels: VoiceChannelInfo[];
  busy: boolean;
  send: Send;
};

export function VoiceBar({ current, connected, channels, busy, send }: VoiceBarProps) {
  const [chosen, setChosen] = useState("");
  const target = channels.find((channel) => channel.id === chosen) ?? channels[0];

  const leave = () => {
    if (confirm("Leave the voice channel and clear the queue?")) send(COMMANDS.music.leave);
  };

  return (
    <div className="row">
      <span className="grow">{connected ? `In ${current ?? "a voice channel"}` : "Not in a voice channel"}</span>
      {target ? (
        <>
          <select
            aria-label="Voice channel"
            value={target.id}
            disabled={busy}
            onChange={(e) => setChosen(e.target.value)}
          >
            {channels.map((channel) => (
              <option key={channel.id} value={channel.id}>
                {channel.name} ({channel.members.length})
              </option>
            ))}
          </select>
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
