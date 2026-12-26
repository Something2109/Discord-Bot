import { FormEvent } from "react";
import { ErrorText } from "../components/ErrorText";

type SignInProps = { error: string; onToken: (token: string) => void };

export function SignIn({ error, onToken }: SignInProps) {
  const open = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onToken(String(new FormData(event.currentTarget).get("token")));
  };

  return (
    <main className="grid min-h-screen place-items-center p-4">
      <section className="w-full max-w-sm rounded-2xl border border-line bg-panel p-6 shadow-lg">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-accent text-lg font-bold text-accent-text">
            B
          </span>
          <div>
            <h1 className="text-lg font-semibold">Bot panel</h1>
            <p className="text-sm text-muted">Sign in with the token of the bot</p>
          </div>
        </div>
        <form className="flex flex-col gap-3" onSubmit={open}>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Token
            <input
              name="token"
              type="password"
              placeholder="WEB_TOKEN in .env"
              required
              autoComplete="current-password"
              autoFocus
            />
          </label>
          <button className="primary py-2">Open</button>
        </form>
        {error && <ErrorText className="mt-3 text-sm">{error}</ErrorText>}
      </section>
    </main>
  );
}
