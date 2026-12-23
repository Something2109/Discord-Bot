import { AutocompleteQuery, Choice, GuildContext, OptionSpec, defineGroup } from "../../../utils/command/Command";
import { Database } from "../../../utils/database/Database";

export default defineGroup({ description: "Save songs under a name and play them again" });

/** The saved playlists of the guild of the command. */
export function playlists(context: GuildContext) {
  return Database.get(context.guildId)?.playlists;
}

export const noGuildData = "This server is not in the database";
export const unknown = (name: string) => `No playlist named ${name}`;

/** The playlists of the guild containing what is typed, whatever the case. */
export function suggestPlaylists({ typed, guildId }: AutocompleteQuery): Choice[] {
  const key = (text: string) => text.normalize("NFC").toLowerCase();
  return (Database.get(guildId)?.playlists.list() ?? [])
    .filter(({ name }) => key(name).includes(key(typed)))
    .map(({ name }) => ({ name, value: name }));
}

/** The name of a saved playlist. */
export const nameOption: OptionSpec = {
  name: "name",
  description: "The name of the playlist",
  required: true,
  autocomplete: suggestPlaylists,
};
