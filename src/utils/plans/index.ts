import type { Client } from "discord.js";
import { render } from "../command/Discord";
import { Database } from "../database/Database";
import { PANEL_TITLE, serverUpdater } from "../mc-server/instance";
import { PlanRunner } from "./PlanRunner";
import { startPlan } from "./startPlan";

const CHECK_TIME = 20 * 1000;

/** Start the server at the time of the plans from now on, once the bot is logged in. */
export function startPlans(client: Client) {
  const channelOf = async (id: string) => {
    const channel = await client.channels.fetch(id);
    if (!channel?.isSendable()) throw new Error("the bot cannot send messages there");
    return channel;
  };
  const runner = new PlanRunner({
    plans: () => Database.gamePlans,
    async start(plan) {
      // The players also see there when the server is ready, or why it is not
      serverUpdater.channel = await channelOf(plan.channelId);
      return startPlan(plan);
    },
    async send(channelId, users, description) {
      const channel = await channelOf(channelId);
      await channel.send({
        ...render({ description }, PANEL_TITLE),
        content: users.map((id) => `<@${id}>`).join(" "),
        allowedMentions: { users },
      });
    },
  });
  void runner.tick();
  setInterval(() => void runner.tick(), CHECK_TIME).unref();
}
