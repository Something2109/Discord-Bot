import { FormEvent } from "react";
import { COMMANDS } from "../../api/commands";
import { duration } from "./song";
import type { Send } from "../../hooks/useCommand";

type SeekBarProps = { position?: number; length?: number; busy: boolean; send: Send };

export function SeekBar({ position, length, busy, send }: SeekBarProps) {
  const seek = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (await send(COMMANDS.music.seek, String(new FormData(form).get("time")).trim())) form.reset();
  };

  // A song just started is at 0, which has no text
  const times = [position !== undefined && (duration(position) || "0:00"), duration(length)].filter(Boolean);

  return (
    <form className="row" onSubmit={seek}>
      <span className="muted">{times.join(" / ")}</span>
      <input
        className="time"
        name="time"
        aria-label="Seek to"
        placeholder="1:30"
        autoComplete="off"
        maxLength={10}
        required
        disabled={busy}
      />
      <button disabled={busy}>Seek</button>
    </form>
  );
}
