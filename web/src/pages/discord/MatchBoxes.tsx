import type { WordOptions } from "../../../../src/utils/web/types";

const MATCHES: [keyof WordOptions, string][] = [
  ["anywhere", "Anywhere"],
  ["disguised", "Disguised"],
  ["lookalike", "Lookalike"],
];

type MatchBoxesProps = {
  options: WordOptions;
  busy: boolean;
  /** Without a header above that says what they are. */
  alone?: boolean;
  onChange: (change: Partial<WordOptions>) => void;
};

/** How a tracked word is found, a box each. */
export function MatchBoxes({ options, busy, alone, onChange }: MatchBoxesProps) {
  return MATCHES.map(([key, label]) => (
    <label key={key} className="flex items-center gap-1.5 text-sm">
      <input
        type="checkbox"
        checked={options[key]}
        disabled={busy}
        onChange={(e) => onChange({ [key]: e.target.checked })}
      />
      {alone ? `Match ${label.toLowerCase()}` : label}
    </label>
  ));
}
