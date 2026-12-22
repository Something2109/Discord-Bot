import { FormEvent } from "react";
import { Result } from "./Result";
import { useCommand } from "./useCommand";

export function CommandBox() {
  const { result, busy, send } = useCommand();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const line = String(new FormData(event.currentTarget).get("line")).trim();
    if (line) send(line);
  };

  return (
    <section>
      <h2>Command</h2>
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
      <Result result={result} busy={busy} onCommand={send} />
    </section>
  );
}
