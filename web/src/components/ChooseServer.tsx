type ChooseServerProps = { what: string };

/** Shown by a page of one Discord server while none is chosen. */
export function ChooseServer({ what }: ChooseServerProps) {
  return <p className="muted">Choose a server to see its {what}.</p>;
}
