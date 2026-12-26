import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";
import type { PanelState } from "../../../src/utils/web/types";
import { CommandBox } from "../pages/CommandBox";
import { Discord } from "../pages/discord/Discord";
import { Images } from "../pages/discord/Images";
import { Words } from "../pages/discord/Words";
import { Minecraft } from "../pages/minecraft/Minecraft";
import { Players } from "../pages/minecraft/Players";
import { ServerConsole } from "../pages/minecraft/ServerConsole";
import { ServerVersion } from "../pages/minecraft/ServerVersion";
import { Settings } from "../pages/minecraft/Settings";
import { Whitelist } from "../pages/minecraft/Whitelist";
import { Worlds } from "../pages/minecraft/Worlds";
import { Music } from "../pages/music/Music";
import { HOME, PAGES, type PageId } from "./pages";

type PanelRoutesProps = { state: PanelState; guild: string };

/** The page at the address, given its part of the state. */
export function PanelRoutes({ state, guild }: PanelRoutesProps) {
  const { server, worlds, guilds, images } = state;
  const voice = guilds.find((item) => item.id === guild)?.voice ?? [];

  const content: Record<PageId, ReactNode> = {
    status: <Minecraft state={state.minecraft} />,
    console: <ServerConsole running={server.running} />,
    whitelist: <Whitelist whitelist={state.whitelist} running={server.running} />,
    players: <Players players={state.players} />,
    worlds: <Worlds worlds={worlds} guilds={guilds} serverRunning={server.running} />,
    version: <ServerVersion server={server} worlds={worlds} />,
    settings: <Settings settings={server.settings} />,
    music: <Music music={state.music} playlists={state.playlists ?? []} guild={guild} channels={voice} />,
    words: <Words data={state.words} images={images} />,
    images: <Images images={images} />,
    servers: <Discord guilds={guilds} />,
    command: <CommandBox />,
  };

  return (
    <Routes>
      {PAGES.map((page) => (
        <Route key={page.id} path={"tabs" in page ? `${page.path}/:tab?` : page.path} element={content[page.id]} />
      ))}
      <Route path="*" element={<Navigate to={HOME} replace />} />
    </Routes>
  );
}
