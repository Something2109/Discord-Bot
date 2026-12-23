import { defineCommand } from "../../../utils/command/Command";
import { formatTime } from "../../../utils/music/time";
import { playlists } from "./_group";

export default defineCommand({
  name: "list",
  description: "List the saved playlists",
  guild: true,
  run(context) {
    const saved = playlists(context)?.list() ?? [];
    if (saved.length === 0) return "No playlist saved";

    return {
      description: saved
        .map(({ name, count, length }) => `**${name}**: ${count} songs${length ? `, ${formatTime(length)}` : ""}`)
        .join("\n")
        .slice(0, 4000),
      select: {
        placeholder: "Play a playlist",
        command: "music playlist play",
        choices: saved.map(({ name }) => ({ name, value: name })),
        newMessage: true,
      },
    };
  },
});
