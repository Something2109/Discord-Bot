import { NavLink } from "react-router";
import { Icon } from "../components/Icon";
import { PAGES, PageGroup } from "./pages";

type SidebarProps = {
  bot?: string;
  /** The groups to mark as active, like Minecraft while its server runs. */
  live: PageGroup[];
  open: boolean;
  onClose: () => void;
};

const GROUPS = [...new Set(PAGES.map((page) => page.group))];
const GROUP = "mb-1 flex items-center gap-2 px-2 text-xs font-semibold tracking-wide text-muted uppercase";
const LINK = "flex items-center gap-3 rounded-lg p-2 text-sm font-medium no-underline hover:no-underline ";

export function Sidebar({ bot, live, open, onClose }: SidebarProps) {
  return (
    <>
      {open && (
        <button
          className="fixed inset-0 z-30 rounded-none border-0 bg-black/50 md:hidden"
          aria-label="Close the menu"
          onClick={onClose}
        />
      )}
      <nav
        aria-label="Pages"
        className={
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-panel transition-transform " +
          "md:sticky md:top-0 md:h-screen md:translate-x-0 " +
          (open ? "translate-x-0" : "-translate-x-full")
        }
      >
        <div className="flex h-14 items-center gap-3 border-b border-line px-4">
          <span className="grid size-8 place-items-center rounded-lg bg-accent font-bold text-accent-text">
            {(bot ?? "B").charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate font-semibold">{bot ?? "Bot panel"}</span>
          <button className="border-0 bg-transparent p-1 md:hidden" aria-label="Close the menu" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          {GROUPS.map((group) => {
            const pages = PAGES.filter((page) => page.group === group);
            return (
              <div key={group} className="mb-5">
                <p className={GROUP}>
                  {group}
                  {live.includes(group) && (
                    <span className="size-2 rounded-full bg-success" title={`${group} is active`} />
                  )}
                </p>
                {pages.map((page) => (
                  <NavLink
                    key={page.path}
                    to={page.path}
                    onClick={onClose}
                    className={({ isActive }) =>
                      LINK +
                      (isActive ? "bg-accent/15 text-accent" : "text-muted hover:bg-raised hover:text-text")
                    }
                  >
                    <Icon name={page.icon} />
                    {page.label}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </div>
      </nav>
    </>
  );
}
