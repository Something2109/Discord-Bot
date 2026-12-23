import type { WhitelistInfo } from "../../utils/web/types";

/** Discord takes 4096 characters. */
const MAX_NAMES = 3800;

/** @param show How a name is written, to keep it from being read as formatting. */
export function listText({ enabled, players, error }: WhitelistInfo, show = (name: string) => name) {
  if (error) return error;

  const state = enabled
    ? "The whitelist is on: only its players and the operators can join."
    : "The whitelist is off: everyone can join.";
  if (players.length === 0) return `${state}\nIt has no player.`;

  let names = "";
  let shown = 0;
  for (const player of players) {
    const next = (shown ? ", " : "") + show(player);
    if (names.length + next.length > MAX_NAMES) break;
    names += next;
    shown++;
  }
  const more = shown < players.length ? ` and ${players.length - shown} more` : "";
  return `${state}\n${players.length} player${players.length === 1 ? "" : "s"}: ${names}${more}`;
}
