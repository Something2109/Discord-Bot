import { FormEvent, useState } from "react";
import type { WhitelistInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { Result } from "./Result";
import { useCommand } from "./useCommand";

type WhitelistProps = { whitelist?: WhitelistInfo; running: boolean };

export function Whitelist({ whitelist, running }: WhitelistProps) {
  const { result, busy, send } = useCommand();
  const [name, setName] = useState("");
  if (!whitelist) {
    return (
      <section>
        <h2>Whitelist</h2>
        <p className="muted">Choose a server to see its whitelist.</p>
      </section>
    );
  }
  const { enabled, players, error } = whitelist;
  const locked = busy || !running;

  const add = async (event: FormEvent) => {
    event.preventDefault();
    await send(COMMANDS.whitelist.add, name.trim());
    setName("");
  };
  const turn = () => {
    if (!enabled) return send(COMMANDS.whitelist.on);
    if (confirm("Turn off the whitelist, and let everyone join?")) send(COMMANDS.whitelist.off);
  };
  const remove = (player: string) => {
    if (confirm(`Remove ${player} from the whitelist?`)) send(COMMANDS.whitelist.remove, player);
  };

  return (
    <section>
      <h2>Whitelist</h2>
      <div className="row">
        <span className="grow">
          {enabled ? "On: only these players and the operators can join." : "Off: everyone can join."}
        </span>
        <button className={enabled ? "danger" : "success"} disabled={locked} onClick={turn}>
          {enabled ? "Turn off" : "Turn on"}
        </button>
      </div>
      {!running && <p className="muted">The server is stopped, start it to change the whitelist.</p>}
      <form className="row" onSubmit={add}>
        <input
          className="grow"
          aria-label="Player to add"
          placeholder="Player name in Minecraft"
          autoComplete="off"
          maxLength={16}
          required
          value={name}
          disabled={locked}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="primary" disabled={locked}>
          Add
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!error && players.length === 0 && <p className="muted">No player in the whitelist.</p>}
      <ul className="songs">
        {players.map((player) => (
          <li key={player}>
            <span className="title">{player}</span>
            <button
              className="danger"
              aria-label={`Remove ${player}`}
              disabled={locked}
              onClick={() => remove(player)}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <Result result={result} busy={busy} onCommand={send} />
    </section>
  );
}
