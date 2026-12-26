import type { IconName } from "../components/Icon";

type Page = {
  id: string;
  path: string;
  group: string;
  label: string;
  icon: IconName;
  /** Its tabs have their own addresses, under the one of the page. */
  tabs?: true;
};

/** The pages of the sidebar, in its order, each at its own address. */
export const PAGES = [
  { id: "status", path: "/minecraft/status", group: "Minecraft", label: "Status", icon: "server" },
  { id: "console", path: "/minecraft/console", group: "Minecraft", label: "Console", icon: "terminal" },
  { id: "whitelist", path: "/minecraft/whitelist", group: "Minecraft", label: "Whitelist", icon: "shield" },
  { id: "players", path: "/minecraft/players", group: "Minecraft", label: "Players", icon: "chart" },
  { id: "worlds", path: "/minecraft/worlds", group: "Minecraft", label: "Worlds", icon: "globe" },
  { id: "version", path: "/minecraft/version", group: "Minecraft", label: "Version", icon: "tag" },
  { id: "settings", path: "/minecraft/settings", group: "Minecraft", label: "Settings", icon: "sliders" },
  { id: "music", path: "/music", group: "Music", label: "Player", icon: "music" },
  { id: "words", path: "/discord/words", group: "Discord", label: "Words", icon: "message", tabs: true },
  { id: "images", path: "/discord/images", group: "Discord", label: "Images", icon: "image" },
  { id: "servers", path: "/discord/servers", group: "Discord", label: "Servers", icon: "users" },
  { id: "command", path: "/command", group: "Tools", label: "Command", icon: "command" },
] as const satisfies readonly Page[];

export type PageId = (typeof PAGES)[number]["id"];
export type PageGroup = (typeof PAGES)[number]["group"];

export const pathOf = (id: PageId) => PAGES.find((page) => page.id === id)!.path;

export const HOME = pathOf("status");
