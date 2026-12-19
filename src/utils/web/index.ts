import { Client } from "discord.js";
import { runLine } from "../command/Cli";
import { DiscordInfo } from "../discord/DiscordInfo";
import { Logger } from "../Logger";
import { MusicManager } from "../music/MusicManager";
import { createWebPanel } from "./WebPanel";

const logger = new Logger("WEB");

/**
 * Open the panel if WEB_PORT is set. It needs WEB_TOKEN, since it runs
 * the commands as the bot owner.
 */
function startWebPanel(client: Client) {
  const port = Number(process.env.WEB_PORT);
  if (!port) return;

  const token = process.env.WEB_TOKEN ?? "";
  if (token.length < 12) {
    logger.warn("Set WEB_TOKEN to at least 12 characters to open the web panel");
    return;
  }

  const discord = new DiscordInfo(client);
  const app = createWebPanel({
    token,
    run: (line, guildId) => runLine(line, "web", guildId),
    knowsGuild: (guildId) => discord.guildName(guildId) !== undefined,
    audit: (message) => logger.log(message),
    state: async (guildId) => ({
      bot: client.user?.tag,
      guilds: discord.guilds(),
      minecraft: await runLine("mc-server status", "web"),
      music: guildId && musicState(discord, guildId),
    }),
  });

  const host = process.env.WEB_HOST || "0.0.0.0";
  app
    .listen(port, host, () => logger.log(`Web panel open on http://${host}:${port}`))
    .on("error", (error) => logger.error(error, "Cannot open the web panel"));
}

function musicState(discord: DiscordInfo, guildId: string) {
  const state = MusicManager.state(guildId);
  if (!state) return undefined;
  const { updatesChannelId, ...rest } = state;
  return { ...rest, updatesChannel: discord.channelName(updatesChannelId) };
}

export { startWebPanel };
