import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type { PanelState } from "../../src/utils/web/types";
import { Panel, PanelContext, createRequest } from "./api";
import { CommandBox, Discord, Minecraft, Music } from "./Sections";
import { Images } from "./Images";
import { Words } from "./Words";

const stored = (key: string) => localStorage.getItem(key) ?? "";

export function App() {
  const [token, setToken] = useState(() => stored("panel-token"));
  const [guild, setGuild] = useState(() => stored("panel-guild"));
  const [state, setState] = useState<PanelState>();
  const [error, setError] = useState("");

  const request = useMemo(
    () =>
      createRequest(token, (message) => {
        setState(undefined);
        setToken("");
        setError(message);
      }),
    [token]
  );

  const refresh = useCallback(async () => {
    const query = guild ? "?guild=" + encodeURIComponent(guild) : "";
    const next: PanelState = await (await request("state" + query)).json();
    setState(next);
    if (guild && !next.guilds.some((item) => item.id === guild)) setGuild("");
  }, [request, guild]);

  useEffect(() => {
    if (!token) return;
    const load = () => !document.hidden && refresh().catch(() => {});
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [token, refresh]);

  const panel: Panel = useMemo(
    () => ({
      request,
      async run(line, args) {
        const response = await request("command", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ line, args, guild: guild || undefined }),
        });
        const { result } = await response.json();
        await refresh().catch(() => {});
        return result;
      },
    }),
    [request, guild, refresh]
  );

  const open = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("token"));
    localStorage.setItem("panel-token", value);
    setError("");
    setToken(value);
  };
  const choose = (value: string) => {
    localStorage.setItem("panel-guild", value);
    setGuild(value);
  };

  return (
    <PanelContext.Provider value={panel}>
      <header>
        <h1>
          Bot panel <span className="muted">{state?.bot && "· " + state.bot}</span>
        </h1>
        <select value={guild} onChange={(e) => choose(e.target.value)} title="The Discord server the commands act on">
          <option value="">No server</option>
          {state?.guilds.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </header>

      {!token && (
        <section>
          <form className="row" onSubmit={open}>
            <input name="token" type="password" placeholder="Token (WEB_TOKEN)" required autoComplete="current-password" />
            <button>Open</button>
          </form>
          <p className="muted">{error}</p>
        </section>
      )}

      {token && state && (
        // Another server starts with empty forms and replies
        <div key={guild}>
          <Minecraft state={state.minecraft} />
          <Music music={state.music} guild={guild} />
          <Words data={state.words} images={state.images} />
          <Images images={state.images} />
          <Discord guilds={state.guilds} />
          <CommandBox />
        </div>
      )}
    </PanelContext.Provider>
  );
}
