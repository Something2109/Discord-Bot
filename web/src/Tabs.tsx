import { NavLink } from "react-router";

type TabsProps = {
  label: string;
  /** Each tab is a page of its own address. */
  tabs: readonly { to: string; label: string }[];
};

export function Tabs({ label, tabs }: TabsProps) {
  return (
    <nav aria-label={label} className="mb-4 flex flex-wrap gap-1 border-b border-line">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className={({ isActive }) =>
            "-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap no-underline hover:no-underline " +
            (isActive ? "border-accent text-text" : "border-transparent text-muted hover:text-text")
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
