import { FormEvent, useState } from "react";
import type { TrackedWord, WordOptions } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { DataTable } from "./DataTable";
import { columnsOf } from "./table";
import type { Send } from "./useCommand";

type WordTableProps = {
  words: TrackedWord[];
  busy: boolean;
  isTicked: (word: string) => boolean;
  onTick: (word: string) => void;
  send: Send;
};

const MATCHES: [keyof WordOptions, string][] = [
  ["anywhere", "Anywhere"],
  ["disguised", "Disguised"],
  ["lookalike", "Lookalike"],
];
const NO_MATCH: WordOptions = { anywhere: false, disguised: false, lookalike: false };
const column = columnsOf<TrackedWord>();

export function WordTable({ words, busy, isTicked, onTick, send }: WordTableProps) {
  const [word, setWord] = useState("");
  const [options, setOptions] = useState(NO_MATCH);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!word.trim()) return;
    const { anywhere, disguised, lookalike } = options;
    const values = [anywhere, disguised, lookalike].map(String);
    if (!(await send(COMMANDS.word.add, word.trim(), ...values))) return;
    setWord("");
    setOptions(NO_MATCH);
  };
  const setMatch = (item: TrackedWord, change: Partial<WordOptions>) => {
    const { anywhere, disguised, lookalike } = { ...item, ...change };
    // The options come after the new word, so give the same one
    send(COMMANDS.word.edit, item.word, item.word, String(anywhere), String(disguised), String(lookalike));
  };
  const rename = (item: TrackedWord) => {
    const next = prompt("New word for " + item.word, item.word)?.trim();
    if (next && next !== item.word) send(COMMANDS.word.edit, item.word, next);
  };
  const remove = (item: TrackedWord) => {
    if (confirm(`Delete ${item.word} and its counts?`)) send(COMMANDS.word.remove, item.word);
  };

  const columns = [
    column.display({
      id: "tick",
      header: () => <span className="sr-only">Ticked</span>,
      cell: ({ row: { original } }) => (
        <input
          type="checkbox"
          aria-label={`Tick ${original.word}`}
          checked={isTicked(original.word)}
          onChange={() => onTick(original.word)}
        />
      ),
    }),
    column.accessor("word", {
      header: "Word",
      enableSorting: true,
      cell: ({ getValue }) => <strong>{getValue()}</strong>,
    }),
    column.accessor("count", { header: "Said", enableSorting: true, meta: { align: "right" } }),
    column.display({
      id: "match",
      header: "Match",
      cell: ({ row: { original } }) => (
        <div className="row gap-x-3">
          {MATCHES.map(([key, label]) => (
            <label key={key} className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                checked={original[key]}
                disabled={busy}
                onChange={(e) => setMatch(original, { [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
        </div>
      ),
    }),
    column.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      meta: { align: "right" },
      cell: ({ row: { original } }) => (
        <div className="row flex-nowrap justify-end">
          <button disabled={busy} onClick={() => rename(original)}>
            Rename
          </button>
          <button className="danger" disabled={busy} onClick={() => remove(original)}>
            Delete
          </button>
        </div>
      ),
    }),
  ];

  return (
    <>
      <p className="muted text-sm">
        Anywhere also finds a word inside others, like bad in badge. Disguised also finds it stretched or split, like
        baaad or b.a.d. Lookalike also finds it without its accents or with digits for letters, like ngoc for ngốc or
        b4d for bad. Use several together only for long words.
      </p>
      <form className="row mb-3" onSubmit={add}>
        <input
          aria-label="New word"
          placeholder="New word"
          value={word}
          disabled={busy}
          onChange={(e) => setWord(e.target.value)}
        />
        {MATCHES.map(([key, label]) => (
          <label key={key} className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={options[key]}
              disabled={busy}
              onChange={(e) => setOptions({ ...options, [key]: e.target.checked })}
            />
            Match {label.toLowerCase()}
          </label>
        ))}
        <button disabled={busy}>Add word</button>
      </form>
      <DataTable
        label="tracked words"
        data={words}
        columns={columns}
        rowId={(item) => item.word}
        empty="No tracked word."
        searchText={(item) => item.word}
        pageSize={15}
      />
    </>
  );
}
