import type { IconName } from "./Icon";

/** The pages of the sidebar, in its order, each at its own address. */
export const PAGES = [
  { path: "/minecraft/status", group: "Minecraft", label: "Status", icon: "server" },
  { path: "/minecraft/console", group: "Minecraft", label: "Console", icon: "terminal" },
  { path: "/minecraft/whitelist", group: "Minecraft", label: "Whitelist", icon: "shield" },
  { path: "/minecraft/players", group: "Minecraft", label: "Players", icon: "chart" },
  { path: "/minecraft/worlds", group: "Minecraft", label: "Worlds", icon: "globe" },
  { path: "/minecraft/version", group: "Minecraft", label: "Version", icon: "tag" },
  { path: "/minecraft/settings", group: "Minecraft", label: "Settings", icon: "sliders" },
  { path: "/music", group: "Music", label: "Player", icon: "music" },
  { path: "/discord/words", group: "Discord", label: "Words", icon: "message" },
  { path: "/discord/images", group: "Discord", label: "Images", icon: "image" },
  { path: "/discord/servers", group: "Discord", label: "Servers", icon: "users" },
  { path: "/command", group: "Tools", label: "Command", icon: "command" },
] as const satisfies readonly { path: string; group: string; label: string; icon: IconName }[];

export type PageInfo = (typeof PAGES)[number];
export type PagePath = PageInfo["path"];
export type PageGroup = PageInfo["group"];

export const HOME: PagePath = "/minecraft/status";
