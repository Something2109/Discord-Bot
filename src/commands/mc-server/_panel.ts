import { Button, Choice, Reply } from "../../utils/command/Command";
import { PlayerInfo, ServerStatus } from "../../utils/mc-server/Server";

const statusText: Record<ServerStatus, string> = {
  [ServerStatus.Online]: "🟢 Online",
  [ServerStatus.Offline]: "⚫ Offline",
  [ServerStatus.Starting]: "🟡 Starting",
  [ServerStatus.Stopping]: "🟠 Stopping",
};

interface ServerState {
  status: ServerStatus;
  world?: string;
  address?: string;
  players: PlayerInfo[];
  /** The worlds the guild can start. */
  worlds: Choice[];
}

/**
 * The panel of the server: its status, world, address and players,
 * with the buttons that fit its status, and a menu of the worlds
 * to start when it is offline.
 * @param description What the command did, shown on top.
 */
function buildServerPanel(description: string, state: ServerState): Reply {
  const { status, players } = state;

  const buttons: Button[] = [];
  if (status === ServerStatus.Offline) {
    buttons.push({ label: "▶ Start", command: "mc-server start", style: "success" });
  } else if (status === ServerStatus.Online) {
    buttons.push({ label: "⏹ Stop", command: "mc-server stop", style: "danger" });
  }
  buttons.push({ label: "🔄 Refresh", command: "mc-server status" });

  const choices = status === ServerStatus.Offline ? state.worlds : [];

  return {
    description,
    fields: [
      { name: "Status", value: statusText[status] },
      { name: "World", value: state.world ?? "No world is available now" },
      { name: "Address", value: state.address ?? "No address set, ask the bot owner" },
      {
        name: `Players (${players.length})`,
        value:
          players
            .map((player) => `${player.name}, joined ${player.time.toLocaleTimeString()}`)
            .join("\n") || "Nobody",
      },
    ],
    buttons,
    select:
      choices.length > 0
        ? { placeholder: "Start a world", command: "mc-server start", choices }
        : undefined,
  };
}

export { buildServerPanel, ServerState };
