import type { Client } from "discord.js";
import { render } from "../command/Discord";
import { Database } from "../database/Database";
import { WeeklySummary } from "./WeeklySummary";
import { describeWeek } from "./describeWeek";

const SUMMARY_TITLE = "Weekly summary";
const CHECK_TIME = 5 * 60 * 1000;

/** Send the weekly summaries from now on, once the bot is logged in. */
function startWeeklySummary(client: Client) {
  const summary = new WeeklySummary({
    store: () => Database.weeklySummaries,
    build: describeWeek,
    async send(channelId, reply) {
      const channel = await client.channels.fetch(channelId);
      if (!channel?.isSendable()) throw new Error("the bot cannot send messages there");
      await channel.send({ ...render(reply, SUMMARY_TITLE), allowedMentions: { parse: [] } });
    },
  });
  void summary.tick();
  setInterval(() => void summary.tick(), CHECK_TIME).unref();
}

export { SUMMARY_TITLE, startWeeklySummary };
