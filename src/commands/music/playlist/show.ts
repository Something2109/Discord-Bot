import { defineCommand } from "../../../utils/command/Command";
import { songPage } from "../_group";
import { nameOption, playlists, unknown } from "./_group";

export default defineCommand<{ name: string; page?: number }>({
  name: "show",
  description: "Show the songs of a saved playlist",
  options: [nameOption, { name: "page", description: "The page of the playlist", type: "integer" }],
  guild: true,
  run(context) {
    const { name: typed, page: wanted = 1 } = context.options;
    const saved = playlists(context);
    // The name as it is saved is short enough for the buttons
    const name = saved?.find(typed);
    const songs = name && saved?.songs(name);
    if (!songs) return unknown(typed);

    const { page, pages, fields } = songPage(songs, wanted);
    const show = `music playlist show "${name}"`;
    return {
      description: `${name}, page ${page} of ${pages}:`,
      fields,
      buttons: [
        { label: "◀", command: `${show} ${page - 1}`, disabled: page <= 1 },
        { label: "▶", command: `${show} ${page + 1}`, disabled: page >= pages },
        { label: "▶ Play", command: `music playlist play "${name}"`, newMessage: true },
      ],
    };
  },
});
