import type { ReactNode } from "react";

const TONES = { success: "bg-success/15 text-success", accent: "bg-accent/15 text-accent" } as const;

type BadgeProps = { tone: keyof typeof TONES; children: ReactNode };

/** What is special about a row, after its name. */
export function Badge({ tone, children }: BadgeProps) {
  return <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${TONES[tone]}`}>{children}</span>;
}
