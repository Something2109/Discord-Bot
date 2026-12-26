import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import type { PanelState } from "../../src/utils/web/types";
import {
  createRequest,
  fetchImage,
  fetchLog,
  fetchState,
  fetchVersions,
  RequestError,
  sendCommand,
  uploadImage,
} from "./api";
import { CommandBox } from "./CommandBox";
import { Discord } from "./Discord";
import { ErrorText } from "./ErrorText";
import { Header } from "./Header";
import { Images } from "./Images";
import { Minecraft } from "./Minecraft";
import { Music } from "./Music";
import { Players } from "./Players";
import { ServerConsole } from "./ServerConsole";
import { ServerVersion } from "./ServerVersion";
import { Settings } from "./Settings";
import { Worlds } from "./Worlds";
import { Whitelist } from "./Whitelist";
import { HOME, PageGroup } from "./pages";
import { Panel, PanelContext } from "./panelContext";
import { Sidebar } from "./Sidebar";
import { SignIn } from "./SignIn";
import { Words } from "./Words";

const stored = (key: string) => localStorage.getItem(key) ?? "";

/** Wider on a big screen; a column, so a page of one card can fill it. */
const MAIN = "mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6 xl:max-w-6xl 2xl:max-w-[110rem] 2xl:p-8";

export function App() {
  const [token, setToken] = useState(() => stored("panel-token"));
  const [guild, setGuild] = useState(() => stored("panel-guild"));
  const [state, setState] = useState<PanelState>();
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [menu, setMenu] = useState(false);
  // What is asked last, as an older answer may come after it
  const shown = useRef(guild);
  const asked = useRef(0);
  useLayoutEffect(() => {
    shown.current = guild;
  }, [guild]);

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
    // A command sent before the server changed ends with the refresh of the old one
    if (shown.current !== guild) return;
    const turn = ++asked.current;
    const late = () => shown.current !== guild || asked.current !== turn;
    try {
      const next = await fetchState(request, guild);
      if (late()) return;
      setState(next);
      setLoadError("");
      // Back to the saved server, once the bot is in it again or connected to Discord
      const saved = stored("panel-guild");
      if (!guild && next.guilds.some((item) => item.id === saved)) setGuild(saved);
    } catch (failure) {
      if (late()) return;
      // The bot is not in the server: without it, the others can be chosen
      if (guild && failure instanceof RequestError && failure.status === 404) return setGuild("");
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

  const versions = useCallback(() => fetchVersions(request), [request]);

  const panel: Panel = useMemo(
    () => ({
      image,
      log,
      versions,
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
    [image, log, versions, request, guild, refresh]
  );

  const signIn = (value: string) => {
    localStorage.setItem("panel-token", value);
    setError("");
    setToken(value);
  };
  const signOut = () => {
    localStorage.removeItem("panel-token");
    setState(undefined);
    setToken("");
  };
  const choose = (value: string) => {
    localStorage.setItem("panel-guild", value);
    setGuild(value);
  };

  if (!token) return <SignIn error={error} onToken={signIn} />;

  const live: PageGroup[] = [];
  if (state?.server.running) live.push("Minecraft");
  if (state?.music?.playing && !state.music.paused) live.push("Music");

  return (
    <PanelContext.Provider value={panel}>
      <BrowserRouter>
        <div className="flex min-h-screen">
          <Sidebar bot={state?.bot} live={live} open={menu} onClose={() => setMenu(false)} />
          <div className="flex min-w-0 flex-1 flex-col">
            <Header
              guilds={state?.guilds ?? []}
              guild={guild}
              onGuild={choose}
              running={state?.server.running}
              onMenu={() => setMenu(true)}
              onSignOut={signOut}
            />
            {loadError && (
              <ErrorText className="border-b border-danger/30 bg-danger/10 px-4 py-2 text-sm">
                Cannot load from the bot: {loadError}
              </ErrorText>
            )}
            <main className={MAIN}>
              {!state && !loadError && <p className="muted">Loading</p>}
              {state && (
                // Another server starts with empty forms and replies
                <Routes key={guild}>
                  <Route path="/minecraft/status" element={<Minecraft state={state.minecraft} />} />
                  <Route path="/minecraft/console" element={<ServerConsole running={state.server.running} />} />
                  <Route
                    path="/minecraft/whitelist"
                    element={<Whitelist whitelist={state.whitelist} running={state.server.running} />}
                  />
                  <Route path="/minecraft/players" element={<Players players={state.players} />} />
                  <Route
                    path="/minecraft/worlds"
                    element={
                      <Worlds worlds={state.worlds} guilds={state.guilds} serverRunning={state.server.running} />
                    }
                  />
                  <Route
                    path="/minecraft/version"
                    element={<ServerVersion server={state.server} worlds={state.worlds} />}
                  />
                  <Route path="/minecraft/settings" element={<Settings settings={state.server.settings} />} />
                  <Route
                    path="/music"
                    element={
                      <Music
                        music={state.music}
                        playlists={state.playlists ?? []}
                        guild={guild}
                        channels={state.guilds.find((item) => item.id === guild)?.voice ?? []}
                      />
                    }
                  />
                  <Route path="/discord/words/:tab?" element={<Words data={state.words} images={state.images} />} />
                  <Route path="/discord/images" element={<Images images={state.images} />} />
                  <Route path="/discord/servers" element={<Discord guilds={state.guilds} />} />
                  <Route path="/command" element={<CommandBox />} />
                  <Route path="*" element={<Navigate to={HOME} replace />} />
                </Routes>
              )}
            </main>
          </div>
        </div>
      </BrowserRouter>
    </PanelContext.Provider>
  );
}
