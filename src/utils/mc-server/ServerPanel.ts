import { Message } from "discord.js";
import { Button, Choice, Reply } from "../command/Command";
import { render } from "../command/Discord";
import { Logger } from "../Logger";
import { PlayerInfo, Server, ServerStatus } from "./Server";
import { WorldScope, guildScope } from "./world/guildScope";
import { WorldService } from "./world/WorldService";

const statusText: Record<ServerStatus, string> = {
  [ServerStatus.Online]: "🟢 Online",
  [ServerStatus.Offline]: "⚫ Offline",
  [ServerStatus.Starting]: "🟡 Starting",
  [ServerStatus.Stopping]: "🟠 Stopping",
};

type ServerState = {
  status: ServerStatus;
  world?: string;
  address?: string;
  players: PlayerInfo[];
  /** The worlds the guild can start. */
  worlds: Choice[];
};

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

/**
 * The panels of the server sent on Discord, edited as the server changes.
 * Only the last one of each channel is kept up to date.
 */
class ServerPanel {
  private readonly logger = new Logger("MCS");
  /** The last panel of each channel. */
  private readonly sent = new Map<string, { message: Message; scope: WorldScope }>();
  private refreshing: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly server: Pick<Server, "status" | "world" | "address" | "playerList" | "on">,
    private readonly worlds: Pick<WorldService, "get" | "list">,
    private readonly title: string
  ) {
    server.on("change", () => (this.refreshing = this.refresh()));
  }

  /**
   * The panel as a reply, tracked once it is sent.
   * @param description What the command did, shown on top.
   * @param scope Who sees it: a guild is only offered its worlds.
   */
  async reply(description: string, scope: WorldScope): Promise<Reply> {
    const { server, worlds } = this;
    const panel = buildServerPanel(description, {
      status: await server.status(),
      world: worlds.get(server.world)?.name,
      address: server.address,
      players: server.playerList,
      worlds: worlds
        .list(guildScope(scope))
        // A world not in a guild cannot be started
        .filter((item) => item.guild)
        .map((item) => ({ name: item.name, value: item.id })),
    });
    return { ...panel, onSent: (message) => this.sent.set(message.channelId, { message, scope }) };
  }

  /** Wait for the last refresh, before the bot exits. */
  async settled() {
    await this.refreshing;
  }

  private async refresh() {
    await Promise.all(
      [...this.sent].map(async ([channel, panel]) => {
        try {
          const reply = await this.reply("Updated with the server", panel.scope);
          await panel.message.edit(render(reply, this.title));
        } catch (error) {
          // Deleted, or the bot lost access to it: stop updating it
          this.logger.error(error, "Cannot update the server panel");
          if (this.sent.get(channel) === panel) this.sent.delete(channel);
        }
      })
    );
  }
}

export { ServerPanel, ServerState, buildServerPanel };
