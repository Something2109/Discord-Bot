import { FormEvent, useState } from "react";
import type { TrackedWord } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";
import { WordRow } from "./WordRow";

type WordListProps = {
  words: TrackedWord[];
  busy: boolean;
  isTicked: (word: string) => boolean;
  onTick: (word: string) => void;
  send: Send;
};

export function WordList({ words, busy, isTicked, onTick, send }: WordListProps) {
  const [word, setWord] = useState("");
  const [anywhere, setAnywhere] = useState(false);
  const [disguised, setDisguised] = useState(false);
  const [lookalike, setLookalike] = useState(false);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!word.trim()) return;
    const options = [anywhere, disguised, lookalike].map(String);
    await send(COMMANDS.word.add, word.trim(), ...options);
    setWord("");
    setAnywhere(false);
    setDisguised(false);
    setLookalike(false);
  };

  return (
    <>
      <h3>Words</h3>
      <p className="muted">
        Match anywhere also finds a word inside others, like bad in badge. Match disguised also finds it stretched or
        split, like baaad or b.a.d. Match lookalike also finds it without its accents or with digits for
        letters, like ngoc for ngốc or b4d for bad. Use several together only for long words.
      </p>
      {words.length === 0 && <p className="muted">No tracked word.</p>}
      <table>
        <tbody>
          {words.map((item) => (
            <WordRow
              key={item.word}
              item={item}
              busy={busy}
              ticked={isTicked(item.word)}
              onTick={() => onTick(item.word)}
              send={send}
            />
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
        <label>
          <input
            type="checkbox"
            checked={anywhere}
            disabled={busy}
            onChange={(e) => setAnywhere(e.target.checked)}
          />{" "}
          Match anywhere
        </label>
        <label>
          <input
            type="checkbox"
            checked={disguised}
            disabled={busy}
            onChange={(e) => setDisguised(e.target.checked)}
          />{" "}
          Match disguised
        </label>
        <label>
          <input
            type="checkbox"
            checked={lookalike}
            disabled={busy}
            onChange={(e) => setLookalike(e.target.checked)}
          />{" "}
          Match lookalike
        </label>
        <button disabled={busy}>Add word</button>
      </form>
    </>
  );
}
