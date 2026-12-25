import { useLocation } from "react-router";
import type { GuildInfo } from "../../src/utils/web/types";
import { Icon } from "./Icon";
import { PAGES } from "./pages";

type HeaderProps = {
  guilds: GuildInfo[];
  guild: string;
  onGuild: (id: string) => void;
  /** Undefined while the state is not loaded yet. */
  running?: boolean;
  onMenu: () => void;
  onSignOut: () => void;
};

export function Header({ guilds, guild, onGuild, running, onMenu, onSignOut }: HeaderProps) {
  const { pathname } = useLocation();
  const page = PAGES.find((item) => pathname === item.path || pathname.startsWith(item.path + "/"));
  const chosen = guilds.find((item) => item.id === guild);

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur">
      <button className="border-0 bg-transparent p-1 md:hidden" aria-label="Open the menu" onClick={onMenu}>
        <Icon name="menu" />
      </button>
      <h1 className="min-w-0 flex-1 truncate text-base font-semibold">
        {page && <span className="text-muted max-sm:hidden">{page.group} › </span>}
        {page?.label ?? "Bot panel"}
      </h1>
      {running !== undefined && (
        <span
          className={
            "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium max-sm:hidden " +
            (running ? "bg-success/15 text-success" : "bg-raised text-muted")
          }
        >
          <span className={"size-2 rounded-full " + (running ? "bg-success" : "bg-muted")} />
          {running ? "Minecraft online" : "Minecraft offline"}
        </span>
      )}
      <label className="flex min-w-0 items-center gap-2">
        {chosen?.icon ? (
          <img className="size-7 rounded-full" src={chosen.icon} alt="" />
        ) : (
          <span
            className="grid size-7 shrink-0 place-items-center rounded-full bg-raised text-xs text-muted"
            aria-hidden="true"
          >
            {chosen?.name.charAt(0) ?? "—"}
          </span>
        )}
        <span className="sr-only">Discord server</span>
        <select
          className="w-32 min-w-0 sm:w-56"
          value={guild}
          onChange={(e) => onGuild(e.target.value)}
          title="The Discord server the commands act on"
        >
          <option value="">No server</option>
          {guilds.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <button
        className="border-0 bg-transparent p-1.5 text-muted"
        aria-label="Sign out"
        title="Sign out"
        onClick={onSignOut}
      >
        <Icon name="logout" />
      </button>
    </header>
  );
}
