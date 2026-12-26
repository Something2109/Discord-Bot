import type { ReactNode } from "react";

type ErrorTextProps = { className?: string; children: ReactNode };

/** An error, read at once by screen readers. */
export function ErrorText({ className = "", children }: ErrorTextProps) {
  return (
    <p className={`error ${className}`} role="alert">
      {children}
    </p>
  );
}
