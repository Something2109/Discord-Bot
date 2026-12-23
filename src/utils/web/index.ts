import { Client } from "discord.js";
import { runLine } from "../command/Cli";
import { config } from "../Config";
import { Database } from "../database/Database";
import { DiscordInfo } from "../discord/DiscordInfo";
import { images } from "../images/ImageStore";
import { Logger } from "../Logger";
import { server, whitelist, worlds } from "../mc-server/instance";
import { ServerStatus } from "../mc-server/Server";
import { MusicManager } from "../music/MusicManager";
import { PanelState } from "./types";
import { createWebPanel } from "./WebPanel";

const logger = new Logger("WEB");

/**
 * Open the panel if WEB_PORT is set. It needs WEB_TOKEN, since it runs
 * the commands as the bot owner. Config.check warns about bad values.
 */
function startWebPanel(client: Client) {
  const port = config.get("web.port") as number | undefined;
  if (!port) return;

  const token = config.get("web.token") as string | undefined;
  if (!token) {
    logger.warn("Set WEB_TOKEN to at least 12 characters to open the web panel");
    return;
  }

  const discord = new DiscordInfo(client);
  const app = createWebPanel({
    token,
    run: (line, guildId, args) => runLine(line, "web", guildId, args),
    images,
    log: (after) => server.log.since(after),
    knowsGuild: (guildId) => discord.guildName(guildId) !== undefined,
    audit: (message) => logger.log(message),
    state: async (guildId): Promise<PanelState> => ({
      bot: client.user?.tag,
      guilds: discord.guilds(),
      minecraft: await runLine("mc-server status", "web"),
      music: guildId ? musicState(discord, guildId) : undefined,
      playlists: guildId ? Database.get(guildId)?.playlists.list() : undefined,
      images: images.list(),
      words: guildId ? wordState(guildId) : undefined,
      server: await serverState(),
      whitelist: whitelist.info(),
      worlds: worldState(),
    }),
  });

  const host = String(config.get("web.host"));
  app
    .listen(port, host, () => logger.log(`Web panel open on http://${host}:${port}`))
    .on("error", (error) => logger.error(error, "Cannot open the web panel"));
}

async function serverState() {
  return {
    running: (await server.status()) !== ServerStatus.Offline,
    version: server.jar.installed?.version,
    custom: server.jar.isCustom,
    busy: server.jar.busy,
    settings: config.list(),
  };
}

function worldState() {
  return worlds.list().map((world) => ({
    ...world,
    modified: world.modified?.toISOString(),
    backups: worlds.backups(world.folder).map(({ time, ...backup }) => ({ ...backup, time: time.toISOString() })),
  }));
}

function wordState(guildId: string) {
  const data = Database.get(guildId);
  if (!data) return undefined;
  return { words: data.words.wordList(), replies: data.sentences.all() };
}

function musicState(discord: DiscordInfo, guildId: string) {
  const state = MusicManager.state(guildId);
  if (!state) return undefined;
  const { updatesChannelId, voiceChannelId, ...rest } = state;
  return {
    ...rest,
    voiceChannel: discord.channelName(voiceChannelId),
    updatesChannel: discord.channelName(updatesChannelId),
  };
}

export { startWebPanel };
