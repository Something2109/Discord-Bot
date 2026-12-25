/** A guild the bot is in. */
type KnownGuild = { id: string; name: string };

/**
 * The guild given by its id or its name, among the guilds of the bot: a world given to any other
 * could never be started.
 * @returns The guild, or why there is none.
 */
function findGuild(guilds: KnownGuild[], given: string): { id: string } | string {
  const byId = guilds.find((guild) => guild.id === given);
  if (byId) return { id: byId.id };

  const lower = given.toLowerCase();
  const matches = guilds.filter((guild) => guild.name.toLowerCase() === lower);
  if (matches.length === 1) return { id: matches[0].id };
  if (matches.length > 1) {
    return `More than one server is named "${given}": ${matches.map((guild) => guild.id).join(", ")}`;
  }
  return `The bot is in no server named or with the id "${given}"`;
}

export { findGuild, KnownGuild };
