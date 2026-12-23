import { ChannelType, Client, Events, Guild } from "discord.js";
import type { GuildInfo } from "../web/types";

/** Without an event, the snapshot is still rebuilt after this time. */
const MAX_AGE = 60_000;

/**
 * The Discord guilds, channels and users the web panel shows.
 * Read only from the gateway cache of discord.js, never from the REST API,
 * so polling the panel cannot hit the rate limits. The snapshot is kept
 * until an event changes it, or for a minute at most.
 */
class DiscordInfo {
  private snapshot?: { at: number; guilds: GuildInfo[] };

  constructor(private readonly client: Client) {
    const clear = () => (this.snapshot = undefined);
    for (const event of [
      Events.GuildCreate,
      Events.GuildDelete,
      Events.GuildUpdate,
      Events.ChannelCreate,
      Events.ChannelDelete,
      Events.ChannelUpdate,
      Events.VoiceStateUpdate,
    ]) {
      // Each event has its own arguments, none is needed here
      (client as unknown as NodeJS.EventEmitter).on(event, clear);
    }
  }

  guilds(now = Date.now()): GuildInfo[] {
    if (!this.snapshot || now - this.snapshot.at > MAX_AGE) {
      this.snapshot = { at: now, guilds: [...this.client.guilds.cache.values()].map(describe) };
    }
    return this.snapshot.guilds;
  }

  guildName(id: string) {
    return this.guilds().find((guild) => guild.id === id)?.name;
  }

  /** The name of a user in a guild, or the id if not cached. */
  userName(guildId: string, id: string) {
    const member = this.client.guilds.cache.get(guildId)?.members?.cache.get(id);
    return member?.displayName ?? this.client.users.cache.get(id)?.displayName ?? id;
  }

  /** The name of a cached channel, if the bot can see it. */
  channelName(id: string | undefined) {
    const channel = id ? this.client.channels.cache.get(id) : undefined;
    return channel && "name" in channel ? channel.name ?? undefined : undefined;
  }
}

function describe(guild: Guild): GuildInfo {
  const voice = guild.channels.cache
    .filter((channel) => channel.type === ChannelType.GuildVoice || channel.type === ChannelType.GuildStageVoice)
    .map((channel) => ({
      id: channel.id,
      name: channel.name,
      members: guild.voiceStates.cache
        .filter((state) => state.channelId === channel.id)
        .map((state) => state.member?.displayName ?? guild.client.users.cache.get(state.id)?.username ?? state.id),
    }))
    .filter((channel) => channel.members.length > 0);

  return {
    id: guild.id,
    name: guild.name,
    icon: guild.iconURL({ size: 64 }) ?? undefined,
    memberCount: guild.memberCount,
    voice,
  };
}

export { DiscordInfo };
