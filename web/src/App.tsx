import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type { PanelState } from "../../src/utils/web/types";
import { createRequest, fetchImage, fetchLog, fetchState, sendCommand, uploadImage } from "./api";
import { CommandBox } from "./CommandBox";
import { Discord } from "./Discord";
import { Images } from "./Images";
import { Minecraft } from "./Minecraft";
import { Music } from "./Music";
import { ServerConsole } from "./ServerConsole";
import { ServerVersion } from "./ServerVersion";
import { Settings } from "./Settings";
import { Worlds } from "./Worlds";
import { Whitelist } from "./Whitelist";
import { Panel, PanelContext } from "./panelContext";
import { Words } from "./Words";

const stored = (key: string) => localStorage.getItem(key) ?? "";

export function App() {
  const [token, setToken] = useState(() => stored("panel-token"));
  const [guild, setGuild] = useState(() => stored("panel-guild"));
  const [state, setState] = useState<PanelState>();
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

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
    try {
      const next = await fetchState(request, guild);
      setState(next);
      setLoadError("");
      if (guild && !next.guilds.some((item) => item.id === guild)) setGuild("");
    } catch (failure) {
      // The last state stays shown, with why it is not updated
      setLoadError((failure as Error).message);
    }
  }, [request, guild]);

  useEffect(() => {
    if (!token) return;
    const load = () => !document.hidden && refresh();
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [token, refresh]);

  // Kept apart so the images are not fetched again when the server changes
  const image = useCallback((name: string) => fetchImage(request, name), [request]);

  const log = useCallback((after: number) => fetchLog(request, after), [request]);

  const panel: Panel = useMemo(
    () => ({
      image,
      log,
      async run(line, args) {
        const result = await sendCommand(request, line, args, guild);
        await refresh();
        return result;
      },
      async upload(file) {
        const result = await uploadImage(request, file);
        await refresh();
        return result;
      },
    }),
    [image, log, request, guild, refresh]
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
        <select aria-label="Discord server" value={guild} onChange={(e) => choose(e.target.value)} title="The Discord server the commands act on">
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
            <input name="token" type="password" aria-label="Token" placeholder="Token (WEB_TOKEN)" required autoComplete="current-password" />
            <button>Open</button>
          </form>
          <p className="muted">{error}</p>
        </section>
      )}

      {token && !state && !loadError && <p className="muted">Loading</p>}
      {token && loadError && (
        <p className="error" role="alert">
          Cannot load from the bot: {loadError}
        </p>
      )}

      {token && state && (
        // Another server starts with empty forms and replies
        <div key={guild}>
          <Minecraft state={state.minecraft} />
          <ServerConsole running={state.server.running} />
          <Whitelist whitelist={state.whitelist} running={state.server.running} />
          <Worlds worlds={state.worlds} guilds={state.guilds} serverRunning={state.server.running} />
          <ServerVersion server={state.server} worlds={state.worlds} />
          <Settings settings={state.server.settings} />
          <Music
            music={state.music}
            playlists={state.playlists ?? []}
            guild={guild}
            channels={state.guilds.find((item) => item.id === guild)?.voice ?? []}
          />
          <Words data={state.words} images={state.images} />
          <Images images={state.images} />
          <Discord guilds={state.guilds} />
          <CommandBox />
        </div>
      )}
    </PanelContext.Provider>
  );
}
