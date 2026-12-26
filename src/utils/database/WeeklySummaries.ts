import { SqliteStore } from "./Store";

/** The week is the day it was due, a Monday like 2026-12-28. */
type SummaryLink = { guildId: string; channelId: string; week: string };

/** The channel each guild gets its weekly summary in, and the last week it was sent. */
type SummaryStore = {
  list(): SummaryLink[];
  /** Choose the channel, keeping the last week sent if the guild already had one. */
  set(link: SummaryLink): void;
  setWeek(guildId: string, week: string): void;
  /** @returns False if the guild had none. */
  remove(guildId: string): boolean;
};

function weeklySummaries({ db }: SqliteStore): SummaryStore {
  return {
    list() {
      return db
        .prepare("SELECT guild_id, channel_id, week FROM weekly_summary")
        .all()
        .map((row) => ({
          guildId: row.guild_id as string,
          channelId: row.channel_id as string,
          week: row.week as string,
        }));
    },
    set({ guildId, channelId, week }) {
      db.prepare(
        `INSERT INTO weekly_summary (guild_id, channel_id, week) VALUES (?, ?, ?)
         ON CONFLICT (guild_id) DO UPDATE SET channel_id = excluded.channel_id`
      ).run(guildId, channelId, week);
    },
    setWeek(guildId, week) {
      db.prepare("UPDATE weekly_summary SET week = ? WHERE guild_id = ?").run(week, guildId);
    },
    remove(guildId) {
      return db.prepare("DELETE FROM weekly_summary WHERE guild_id = ?").run(guildId).changes > 0;
    },
  };
}

export { SummaryStore, weeklySummaries };
