import { RESTJSONErrorCodes } from "discord.js";
import type { Reply } from "../command/Command";
import type { SummaryStore } from "../database/WeeklySummaries";
import { Logger } from "../Logger";
import { dayKey, startOf } from "../words/period";

/** The hour of Monday the summary is sent from. */
const SEND_HOUR = 9;

type SummaryOptions = {
  store: () => SummaryStore;
  /** The summary of the 7 days before this Monday, undefined if nothing happened. */
  build: (guildId: string, monday: Date) => Reply | undefined;
  send: (channelId: string, summary: Reply) => Promise<unknown>;
};

/** The Monday of the last summary that should be sent by now. */
function dueMonday(now: Date): Date {
  const shifted = new Date(now);
  shifted.setHours(now.getHours() - SEND_HOUR);
  return startOf("week", shifted);
}

/**
 * Sends the summary of the past week to the channels that asked for it,
 * late if the bot was not running at the time.
 */
class WeeklySummary {
  private readonly logger = new Logger("SUM");
  private running = false;
  /** The failures already logged, as they are tried again every few minutes. */
  private readonly failed = new Set<string>();

  constructor(private readonly options: SummaryOptions) {}

  /** Called every few minutes. */
  async tick(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      const monday = dueMonday(now);
      const week = dayKey(monday);
      for (const link of this.options.store().list()) {
        if (link.week < week) await this.deliver(link, monday, week);
      }
    } catch (error) {
      this.logger.error(error, "Cannot check the weekly summaries");
    } finally {
      this.running = false;
    }
  }

  private async deliver(link: ReturnType<SummaryStore["list"]>[number], monday: Date, week: string) {
    const { store, build, send } = this.options;
    const { guildId, channelId } = link;
    const key = `${guildId} ${channelId} ${week}`;
    try {
      const summary = build(guildId, monday);
      // Saved first: if it cannot be, the same summary would be sent again and again
      store().setWeek(guildId, week);
      if (summary) await send(channelId, summary);
    } catch (error) {
      if (!this.failed.has(key)) this.logger.error(error, `Cannot send the weekly summary to the channel ${channelId}`);
      this.failed.add(key);
      store().setWeek(guildId, link.week);
      if ((error as { code?: unknown }).code !== RESTJSONErrorCodes.UnknownChannel) return;
      // Another channel may have been chosen meanwhile
      if (store().list().some((item) => item.guildId === guildId && item.channelId === channelId)) {
        store().remove(guildId);
      }
    }
  }
}

export { SEND_HOUR, WeeklySummary, dueMonday };
