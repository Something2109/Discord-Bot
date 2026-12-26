import { Client } from "discord.js";
import { runLine } from "../command/Cli";
import { config } from "../Config";
import { Database } from "../database/Database";
import { DiscordInfo } from "../discord/DiscordInfo";
import { guildTargets, nameTargets } from "../discord/targets";
import { images } from "../images/ImageStore";
import { Logger } from "../Logger";
import { playTimes, server, whitelist, worlds } from "../mc-server/instance";
import { ServerStatus } from "../mc-server/Server";
import { versionTable } from "../mc-server/versionTable";
import { MusicManager } from "../music/MusicManager";
import type { PanelState, Period, WordsInfo } from "./types";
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
    versions: () => versionTable(server.jar),
    knowsGuild: (guildId) => discord.guildName(guildId) !== undefined,
    audit: (message) => logger.log(message),
    fail: (error) => logger.error(error, "A request of the web panel failed"),
    state: async (guildId): Promise<PanelState> => ({
      bot: client.user?.tag,
      guilds: discord.guilds(),
      minecraft: await runLine("mc-server status", "web"),
      music: guildId ? musicState(discord, guildId) : undefined,
      playlists: guildId ? Database.get(guildId)?.playlists.list() : undefined,
      images: images.list(),
      words: guildId ? wordState(discord, client, guildId) : undefined,
      server: await serverState(),
      whitelist: guildId ? whitelist.info(guildId) : undefined,
      players: guildId ? playTimes.list(guildId) : undefined,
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
    custom: server.jar.isCustom,
    busy: server.jar.busy,
    settings: config.list(),
  };
}

function worldState() {
  return worlds.list().map((world) => ({
    ...world,
    modified: world.modified?.toISOString(),
    fileError: worlds.fileError(world.id),
    backups: worlds.backups(world.id).map(({ time, ...backup }) => ({ ...backup, time: time.toISOString() })),
  }));
}

function wordState(discord: DiscordInfo, client: Client, guildId: string): WordsInfo | undefined {
  const data = Database.get(guildId);
  if (!data) return undefined;

  const first = (period: Period) =>
    data.words
      .ranking(undefined, undefined, period)
      .slice(0, 10)
      .map(({ id, count }) => ({ id: id!, name: discord.userName(guildId, id!), count }));
  const targets = guildTargets(client, guildId);
  const exempt = nameTargets(data.wordRules.exempt(), targets);
  return {
    words: data.words.wordList(),
    replies: data.sentences.all(),
    rankings: { all: first("all"), week: first("week"), month: first("month") },
    cooldown: data.wordRules.cooldown,
    exempt,
    exemptable: targets.filter(({ kind, id }) => !exempt.some((item) => item.kind === kind && item.id === id)),
  };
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
