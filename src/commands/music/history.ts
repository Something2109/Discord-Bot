import { time, TimestampStyles, userMention } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { PAGE_SIZE } from "./_group";

/** The longest value of a Discord menu: a longer link would be cut. */
const MAX_VALUE = 100;

export default defineCommand<{ page?: number }>({
  name: "history",
  description: "List the songs played, the last one first",
  options: [{ name: "page", description: "The page of the history", type: "integer" }],
  guild: true,
  run({ guildId, options, source }) {
    const plays = Database.songPlays;
    const pages = Math.ceil(plays.count(guildId) / PAGE_SIZE);
    if (pages === 0) return "No song has been played yet";

    const page = Math.min(Math.max(1, Math.floor(options.page ?? 1)), pages);
    const songs = plays.recent(guildId, PAGE_SIZE, (page - 1) * PAGE_SIZE);
    const when = (at: Date) =>
      source === "discord" ? time(at, TimestampStyles.RelativeTime) : at.toLocaleString();
    // Discord refuses a menu with the same value twice
    const links = new Map(songs.filter(({ url }) => url.length <= MAX_VALUE).map(({ url, title }) => [url, title]));

    return {
      description: `Songs played, page ${page} of ${pages}:`,
      fields: songs.map(({ title, url, by, time: at }) => ({
        name: title,
        value: `${url}\n${when(new Date(at))}${by ? ` · ${userMention(by)}` : ""}`,
      })),
      buttons: [
        { label: "◀", command: `music history ${page - 1}`, disabled: page <= 1 },
        { label: "▶", command: `music history ${page + 1}`, disabled: page >= pages },
        { label: "🏆 Top", command: "music top" },
      ],
      select: {
        placeholder: "Add a song again",
        command: "music add",
        choices: [...links].map(([value, name]) => ({ name, value })),
        newMessage: true,
      },
    };
  },
});
