import { FormEvent, useState } from "react";
import type { Ranking } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";

type WordListProps = {
  words: Ranking[];
  busy: boolean;
  isTicked: (word: string) => boolean;
  onTick: (word: string) => void;
  send: Send;
};

export function WordList({ words, busy, isTicked, onTick, send }: WordListProps) {
  const [word, setWord] = useState("");

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!word.trim()) return;
    await send(COMMANDS.word.add, word.trim());
    setWord("");
  };

  const rename = (old: string) => {
    const next = prompt("New word for " + old, old)?.trim();
    if (next && next !== old) send(COMMANDS.word.edit, old, next);
  };

  const remove = (old: string) => {
    if (confirm(`Delete ${old} and its counts?`)) send(COMMANDS.word.remove, old);
  };

  return (
    <>
      <h3>Words</h3>
      {words.length === 0 && <p className="muted">No tracked word.</p>}
      <table>
        <tbody>
          {words.map((item) => (
            <tr key={item.word}>
              <td>
                <label>
                  <input type="checkbox" checked={isTicked(item.word!)} onChange={() => onTick(item.word!)} />{" "}
                  {item.word}
                </label>
              </td>
              <td className="muted">said {item.count} times</td>
              <td>
                <button disabled={busy} onClick={() => rename(item.word!)}>
                  Rename
                </button>
                <button className="danger" disabled={busy} onClick={() => remove(item.word!)}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form className="row" onSubmit={add}>
        <input
          aria-label="New word"
          placeholder="New word"
          value={word}
          disabled={busy}
          onChange={(e) => setWord(e.target.value)}
        />
        <button disabled={busy}>Add word</button>
      </form>
    </>
  );
}
