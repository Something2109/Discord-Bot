import type { ReactNode } from "react";

type ChipProps = { title?: string; untick: string; onUntick: () => void; children: ReactNode };

/** A ticked item of a list, with a button named `untick` to take it away. */
export function Chip({ title, untick, onUntick, children }: ChipProps) {
  return (
    <li
      className="flex max-w-full items-center gap-1 rounded-full border border-line bg-raised py-0.5 pr-1 pl-2.5 text-sm"
      title={title}
    >
      {children}
      <button
        className="rounded-full border-0 bg-transparent px-1.5 py-0 text-muted hover:text-text"
        aria-label={untick}
        onClick={onUntick}
      >
        ✕
      </button>
    </li>
  );
}
