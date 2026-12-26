/** The paths of each icon, drawn with a stroke on a grid of 24. */
const ICONS = {
  server: ["M4 4h16v6H4z", "M4 14h16v6H4z", "M8 7h.01", "M8 17h.01"],
  terminal: ["M4 17l6-5-6-5", "M12 19h8"],
  shield: ["M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", "M9 12l2 2 4-4"],
  globe: [
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
    "M3 12h18",
    "M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z",
  ],
  tag: ["M3 12V4h8l10 10-8 8z", "M7.5 7.5h.01"],
  sliders: ["M4 6h10", "M18 6h2", "M4 12h4", "M12 12h8", "M4 18h12", "M20 18h0", "M16 4v4", "M10 10v4", "M18 16v4"],
  music: ["M9 18V5l11-2v13", "M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z", "M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"],
  message: ["M4 5h16v11H9l-5 4z"],
  image: ["M4 4h16v16H4z", "M4 16l5-5 4 4 3-3 4 4", "M15 8.5h.01"],
  users: [
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
    "M2 21c0-4 3-6 7-6s7 2 7 6",
    "M16 3.5a4 4 0 0 1 0 7",
    "M19 15c2 .8 3 2.8 3 6",
  ],
  chart: ["M5 20v-8", "M12 20V4", "M19 20v-5"],
  command: ["M5 7l5 5-5 5", "M13 17h6"],
  menu: ["M4 6h16", "M4 12h16", "M4 18h16"],
  close: ["M6 6l12 12", "M18 6L6 18"],
  logout: ["M15 4h4v16h-4", "M10 8l-4 4 4 4", "M6 12h10"],
} as const;

export type IconName = keyof typeof ICONS;

type IconProps = { name: IconName; className?: string };

// Shown next to a text saying the same, so screen readers skip it
export function Icon({ name, className = "size-5" }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}
