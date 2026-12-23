import type { TrackedWord, WordOptions } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";

type WordRowProps = {
  item: TrackedWord;
  busy: boolean;
  ticked: boolean;
  onTick: () => void;
  send: Send;
};

export function WordRow({ item, busy, ticked, onTick, send }: WordRowProps) {
  const { word, count } = item;

  const rename = () => {
    const next = prompt("New word for " + word, word)?.trim();
    if (next && next !== word) send(COMMANDS.word.edit, word, next);
  };

  const remove = () => {
    if (confirm(`Delete ${word} and its counts?`)) send(COMMANDS.word.remove, word);
  };

  const setMatch = (change: Partial<WordOptions>) => {
    const { anywhere, disguised, lookalike } = { ...item, ...change };
    // The options come after the new word, so give the same one
    send(COMMANDS.word.edit, word, word, String(anywhere), String(disguised), String(lookalike));
  };

  return (
    <tr>
      <td>
        <label>
          <input type="checkbox" checked={ticked} onChange={onTick} /> {word}
        </label>
      </td>
      <td className="muted">said {count} times</td>
      <td>
        <div className="row">
          <label>
            <input
              type="checkbox"
              checked={item.anywhere}
              disabled={busy}
              onChange={(e) => setMatch({ anywhere: e.target.checked })}
            />{" "}
            Match anywhere
          </label>
          <label>
            <input
              type="checkbox"
              checked={item.disguised}
              disabled={busy}
              onChange={(e) => setMatch({ disguised: e.target.checked })}
            />{" "}
            Match disguised
          </label>
          <label>
            <input
              type="checkbox"
              checked={item.lookalike}
              disabled={busy}
              onChange={(e) => setMatch({ lookalike: e.target.checked })}
            />{" "}
            Match lookalike
          </label>
        </div>
      </td>
      <td>
        <button disabled={busy} onClick={rename}>
          Rename
        </button>
        <button className="danger" disabled={busy} onClick={remove}>
          Delete
        </button>
      </td>
    </tr>
  );
}
