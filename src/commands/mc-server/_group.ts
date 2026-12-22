import { Message } from "discord.js";
import {
  Context,
  Reply,
  defineGroup,
} from "../../utils/command/Command";
import { render } from "../../utils/command/Discord";
import { Logger } from "../../utils/Logger";
import { buildServerPanel } from "./_panel";
import {
  server,
  worlds,
} from "../../utils/mc-server/instance";

const TITLE = "Minecraft Server";

export default defineGroup({
  description: "Control the Minecraft server",
  title: TITLE,
});

export { server, worlds };

/** Where a panel is shown: the guild decides the worlds offered. */
type PanelScope = Pick<Context, "source" | "guildId">;

/**
 * The panel of the server, with the buttons that fit its status.
 * On Discord, the last panel sent is kept up to date by the server updates.
 * @param description What the command did, shown on top.
 */
export async function serverPanel(
  description: string,
  scope: PanelScope
): Promise<Reply> {
  // The worlds this guild can start, all of them from the console
  const guildScope =
    scope.source === "discord" ? scope.guildId ?? "" : undefined;

  const panel = buildServerPanel(description, {
    status: await server.status(),
    world: worlds.get(server.world)?.name,
    address: server.address,
    players: server.playerList,
    worlds: worlds
      .list(guildScope)
      .filter((item) => item.status !== "missing")
      .map((item) => ({ name: item.name, value: item.folder })),
  });
  return { ...panel, onSent: (message) => trackPanel(message, scope) };
}

const logger = new Logger("MCP");
let tracked: { message: Message; scope: PanelScope } | undefined;

/**
 * Keep the panel message to edit it on the server updates.
 * Only the last panel is kept up to date.
 */
function trackPanel(message: Message, scope: PanelScope) {
  tracked = { message, scope };
}

/**
 * Show the new state of the server in the last panel.
 */
async function refreshPanel() {
  const panel = tracked;
  if (!panel) return;
  try {
    const reply = await serverPanel("Updated with the server", panel.scope);
    await panel.message.edit(render(reply, TITLE));
  } catch (error) {
    // Deleted, or the bot lost access to it: stop updating it
    logger.error(error, "Cannot update the server panel");
    if (tracked === panel) tracked = undefined;
  }
}

server.onChange = () => void refreshPanel();
