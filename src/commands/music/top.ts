import { userMention } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { PERIODS, periodOption, readPeriod, startOf } from "../../utils/words/period";

const SONGS = 10;
const USERS = 5;

export default defineCommand<{ period?: string }>({
  name: "top",
  description: "Show the songs played the most, and who asked for the most songs",
  options: [periodOption],
  guild: true,
  run({ guildId, options }) {
    const period = readPeriod(options.period);
    if (!period) return "The period must be all, week or month.";

    const from = period === "all" ? 0 : startOf(period, new Date()).getTime();
    const songs = Database.songPlays.songs(guildId, SONGS, from);
    if (songs.length === 0) return `No song played, ${PERIODS[period]}`;

    const users = Database.songPlays.users(guildId, USERS, from);
    const asked = users.map(({ id, count }, i) => `${i + 1}. ${userMention(id)}: ${count}`).join("\n");
    return {
      description: `The songs played the most, ${PERIODS[period]}:`,
      fields: [
        ...songs.map(({ title, url, count }, i) => ({
          name: `${i + 1}. ${title}`,
          value: `${url}\nPlayed ${count} time${count > 1 ? "s" : ""}`,
        })),
        ...(asked ? [{ name: "Asked for the most songs", value: asked }] : []),
      ],
    };
  },
});
