import { ChannelType, Client } from "discord.js";
import type { Exemption, Target } from "../web/types";

/** The channels and roles of a guild, from the cache. Threads go with their channel. */
function guildTargets(client: Client | undefined, guildId: string | undefined): Target[] {
  const guild = guildId ? client?.guilds.cache.get(guildId) : undefined;
  if (!guild) return [];

  const channels = [...guild.channels.cache.values()].filter(
    ({ type }) =>
      ![
        ChannelType.GuildCategory,
        ChannelType.PublicThread,
        ChannelType.PrivateThread,
        ChannelType.AnnouncementThread,
      ].includes(type)
  );
  // The role of everyone has the id of the guild
  const roles = [...guild.roles.cache.values()].filter(({ id }) => id !== guild.id);
  return [
    ...channels.map(({ id, name }): Target => ({ kind: "channel", id, name: `#${name}` })),
    ...roles.map(({ id, name }): Target => ({ kind: "role", id, name: `@${name}` })),
  ];
}

/** @returns The channel or role of a mention, an id or a name, or why there is not one. */
function findTarget(typed: string, targets: Target[]): Target | string {
  const text = typed.trim();
  const mention = /^<(#|@&)(\d+)>$/.exec(text);
  const kind = mention && (mention[1] === "#" ? "channel" : "role");
  const byId = targets.find((item) =>
    mention ? item.id === mention[2] && item.kind === kind : item.id === text
  );
  if (byId) return byId;

  const name = text.toLowerCase();
  const found = targets.filter((item) =>
    [item.name, item.name.slice(1)].some((known) => known.toLowerCase() === name)
  );
  if (found.length === 1) return found[0];
  if (found.length === 0) return `There is no channel or role ${text} in this server`;
  return `Several are named ${text}, give the id: ${found.map((item) => `${item.name} ${item.id}`).join(", ")}`;
}

/** Add the names to saved channels and roles, which may be deleted since. */
function nameTargets(saved: Exemption[], targets: Target[]): Target[] {
  return saved.map(
    ({ kind, id }) =>
      targets.find((item) => item.kind === kind && item.id === id) ?? {
        kind,
        id,
        name: `deleted ${kind} ${id}`,
        deleted: true,
      }
  );
}

export { findTarget, guildTargets, nameTargets };
