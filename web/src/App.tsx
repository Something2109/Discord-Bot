import { useState } from "react";
import { BrowserRouter } from "react-router";
import { PanelContext } from "./api/panelContext";
import { ErrorText } from "./components/ErrorText";
import { usePanelState } from "./hooks/usePanelState";
import { Header } from "./layout/Header";
import type { PageGroup } from "./layout/pages";
import { PanelRoutes } from "./layout/PanelRoutes";
import { Sidebar } from "./layout/Sidebar";
import { SignIn } from "./layout/SignIn";

/** Wider on a big screen; a column, so a page of one card can fill it. */
const MAIN = "mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 sm:p-6 xl:max-w-6xl 2xl:max-w-[110rem] 2xl:p-8";

export function App() {
  const { signedIn, refused, guild, state, loadError, panel, signIn, signOut, chooseGuild } = usePanelState();
  const [menu, setMenu] = useState(false);

  if (!signedIn) return <SignIn error={refused} onToken={signIn} />;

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
              onGuild={chooseGuild}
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
              {/* Another server starts with empty forms and replies */}
              {state && <PanelRoutes key={guild} state={state} guild={guild} />}
            </main>
          </div>
        </div>
      </BrowserRouter>
    </PanelContext.Provider>
  );
}
