import { escapeMarkdown, time, TimestampStyles } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import type { Period, PlayerStats } from "../../utils/web/types";
import { playTimes } from "./_group";

const SHOWN = 10;
const PERIODS: [Period, string][] = [
  ["week", "This week"],
  ["month", "This month"],
  ["all", "All time"],
];

/** "3h 05m" from seconds. */
function playTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** The players of a period, who played the most first. */
const ranked = (players: PlayerStats[], period: Period) =>
  players.filter((item) => item[period] > 0).sort((a, b) => b[period] - a[period]);

export default defineCommand<{ player?: string }>({
  name: "stats",
  description: "Show who played the most in the worlds of this server, or the times of a player",
  options: [
    {
      name: "player",
      description: "The name in the game, everyone if empty",
      autocomplete: ({ guildId, typed }) =>
        (guildId ? playTimes.list(guildId) : [])
          .filter(({ player }) => player.toLowerCase().includes(typed.toLowerCase()))
          .map(({ player }) => ({ name: player, value: player })),
    },
  ],
  guild: true,
  run({ guildId, options, source }) {
    const players = playTimes.list(guildId);
    const nameOf = ({ player }: PlayerStats) => (source === "discord" ? escapeMarkdown(player) : player);

    const asked = options.player?.trim();
    if (asked) {
      const found = players.find(({ player }) => player.toLowerCase() === asked.toLowerCase());
      if (!found) return `No player named ${asked} has played in the worlds of this server`;
      const last = new Date(found.lastOnline);
      const seen = source === "discord" ? time(last, TimestampStyles.RelativeTime) : last.toLocaleString();
      return {
        description: nameOf(found),
        fields: [
          ...PERIODS.map(([period, name]) => {
            const rank = ranked(players, period).indexOf(found) + 1;
            return { name, value: playTime(found[period]) + (rank ? ` (#${rank})` : "") };
          }),
          { name: "Last online", value: found.online ? "Playing now" : seen },
        ],
      };
    }

    if (players.length === 0) return "Nobody has played in the worlds of this server yet";
    return {
      description: "Who played the most in the worlds of this server",
      fields: PERIODS.map(([period, name]) => ({
        name,
        value:
          ranked(players, period)
            .slice(0, SHOWN)
            .map((item, i) => `${i + 1}. ${nameOf(item)}: ${playTime(item[period])}`)
            .join("\n") || "Nobody played",
      })),
    };
  },
});
