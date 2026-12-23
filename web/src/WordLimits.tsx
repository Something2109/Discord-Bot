import { FormEvent, useState } from "react";
import type { Target, WordsInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { Result } from "./Result";
import { useCommand } from "./useCommand";

type WordLimitsProps = Pick<WordsInfo, "cooldown" | "exempt" | "exemptable">;

export function WordLimits({ cooldown, exempt, exemptable }: WordLimitsProps) {
  const { result, busy, send } = useCommand();
  const [seconds, setSeconds] = useState("");
  const [target, setTarget] = useState("");

  const save = async (event: FormEvent) => {
    event.preventDefault();
    await send(COMMANDS.wordLimits.cooldown, seconds);
    setSeconds("");
  };
  const add = async (event: FormEvent) => {
    event.preventDefault();
    await send(COMMANDS.wordLimits.exempt, target);
    setTarget("");
  };
  const remove = ({ id, name }: Target) => {
    if (confirm(`Count ${name} again?`)) send(COMMANDS.wordLimits.count, id);
  };

  return (
    <>
      <h3>Cooldown</h3>
      <p className="muted">
        {cooldown > 0
          ? `After an answer, the bot is silent for ${cooldown} seconds; each word of a user counts once meanwhile.`
          : "Off: every time counts and is answered."}
      </p>
      <form className="row" onSubmit={save}>
        <input
          className="grow"
          type="number"
          aria-label="Cooldown in seconds"
          placeholder="Seconds, 0 for off"
          min={0}
          max={86400}
          step={1}
          required
          value={seconds}
          disabled={busy}
          onChange={(e) => setSeconds(e.target.value)}
        />
        <button className="primary" disabled={busy}>
          Save
        </button>
      </form>
      <h3>Not counted</h3>
      {exempt.length === 0 && <p className="muted">Every channel and role is counted.</p>}
      <ul className="songs">
        {exempt.map((item) => (
          <li key={item.kind + item.id}>
            <span className="title">{item.name}</span>
            <button
              className="danger"
              aria-label={`Count ${item.name} again`}
              disabled={busy}
              onClick={() => remove(item)}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <form className="row" onSubmit={add}>
        <select
          className="grow"
          aria-label="Channel or role not to count"
          required
          value={target}
          disabled={busy}
          onChange={(e) => setTarget(e.target.value)}
        >
          <option value="">Channel or role</option>
          {exemptable.map((item) => (
            <option key={item.kind + item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <button className="primary" disabled={busy}>
          Stop counting
        </button>
      </form>
      <Result result={result} busy={busy} onCommand={send} />
    </>
  );
}
