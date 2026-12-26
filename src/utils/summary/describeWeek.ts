import { escapeMarkdown, userMention } from "discord.js";
import type { Reply } from "../command/Command";
import { Database } from "../database/Database";
import { playTime } from "../mc-server/playTime";
import { dayKey } from "../words/period";

const SHOWN = 5;

const top = (lines: string[]) => lines.slice(0, SHOWN).map((line, i) => `${i + 1}. ${line}`).join("\n");

/** The same time some days away, whatever the change of the clocks between. */
const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/**
 * What happened in a guild in the 7 days before a Monday.
 * @param markdown True if it is shown on Discord.
 * @returns Undefined if nothing did.
 */
function describeWeek(guildId: string, monday: Date, markdown = true): Reply | undefined {
  const start = addDays(monday, -7);
  const players = Database.playSessions
    .between(guildId, start.getTime(), monday.getTime())
    .map(({ player, time }) => `${markdown ? escapeMarkdown(player) : player}: ${playTime(time / 1000)}`);
  const users = (Database.get(guildId)?.words.rankingBetween(dayKey(start), dayKey(monday)) ?? []).map(
    ({ id, count }) => `${userMention(id)}: ${count}`
  );
  if (players.length === 0 && users.length === 0) return undefined;

  return {
    description: `From ${dayKey(start)} to ${dayKey(addDays(monday, -1))}`,
    fields: [
      { name: "Played Minecraft the most", value: top(players) },
      { name: "Said the most tracked words", value: top(users) },
    ].filter(({ value }) => value),
  };
}

export { describeWeek };
