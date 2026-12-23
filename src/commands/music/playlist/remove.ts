import { defineCommand } from "../../../utils/command/Command";
import { nameOption, playlists, unknown } from "./_group";

export default defineCommand<{ name: string }>({
  name: "remove",
  description: "Remove a saved playlist",
  options: [nameOption],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const { name } = context.options;
    return playlists(context)?.remove(name) ? `Removed the playlist ${name}` : unknown(name);
  },
});
