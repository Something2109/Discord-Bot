export type WorldRef = { guildId: string; folder: string };

export const GUILD_FOLDER = /^\d{17,20}$/;

export const isGuildId = (value: string): boolean => GUILD_FOLDER.test(value);

export const worldId = (guildId: string, folder: string): string => (guildId ? `${guildId}/${folder}` : folder);

export const parseWorldId = (id: string): WorldRef => {
  const slash = id.indexOf("/");
  return slash < 0 ? { guildId: "", folder: id } : { guildId: id.slice(0, slash), folder: id.slice(slash + 1) };
};
