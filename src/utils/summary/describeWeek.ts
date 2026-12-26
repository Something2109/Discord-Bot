import { escapeMarkdown, userMention } from "discord.js";
import type { Reply } from "../command/Command";
import { Database } from "../database/Database";
import { linkedNames } from "../mc-server/linkedNames";
import { playTime } from "../mc-server/playTime";
import { dayKey } from "../words/period";

const SHOWN = 5;
/** Short enough for all the songs to fit one field of Discord. */
const MAX_TITLE = 80;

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
  const nameOf = linkedNames(guildId, markdown);
  const players = Database.playSessions
    .between(guildId, start.getTime(), monday.getTime())
    .map(({ player, time }) => `${nameOf(player)}: ${playTime(time / 1000)}`);
  const deaths = Database.playerDeaths
    .between(guildId, start.getTime(), monday.getTime())
    .map(({ player, count }) => `${nameOf(player)}: ${count}`);
  const users = (Database.get(guildId)?.words.rankingBetween(dayKey(start), dayKey(monday)) ?? []).map(
    ({ id, count }) => `${userMention(id)}: ${count}`
  );
  const songs = Database.songPlays
    .songs(guildId, SHOWN, start.getTime(), monday.getTime())
    .map(({ title, count }) => ({ title: title.slice(0, MAX_TITLE), count }))
    .map(({ title, count }) => `${markdown ? escapeMarkdown(title) : title}: ${count}`);
  const fields = [
    { name: "Played Minecraft the most", value: top(players) },
    { name: "Died the most", value: top(deaths) },
    { name: "Played songs", value: top(songs) },
    { name: "Said the most tracked words", value: top(users) },
  ].filter(({ value }) => value);
  if (fields.length === 0) return undefined;

  return {
    description: `From ${dayKey(start)} to ${dayKey(addDays(monday, -1))}`,
    fields,
  };
}

export { describeWeek };
