import { FormEvent } from "react";
import { CommandSection } from "../components/CommandSection";
import { useCommand } from "../hooks/useCommand";

export function CommandBox() {
  const { result, busy, send } = useCommand();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const line = String(new FormData(event.currentTarget).get("line")).trim();
    if (line) send(line);
  };

  return (
    <CommandSection title="Command" result={result} busy={busy} send={send}>
      <form className="row" onSubmit={submit}>
        <input
          className="grow"
          name="line"
          aria-label="Command"
          placeholder="Like: world list, mc-version current, music list"
          autoComplete="off"
          disabled={busy}
        />
        <button disabled={busy}>Run</button>
      </form>
    </CommandSection>
  );
}
