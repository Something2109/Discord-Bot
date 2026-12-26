import { Events, Client } from "discord.js";
import { CustomClient } from "../utils/Client";
import { connectChat } from "../utils/mc-server/instance";
import { startPlans } from "../utils/plans";
import { startWeeklySummary } from "../utils/summary";

module.exports = {
  name: Events.ClientReady,
  once: true,
  execute(client: Client) {
    connectChat(client);
    startWeeklySummary(client);
    startPlans(client);
    const customClient = client as CustomClient;
    customClient.logger.log(`Ready! Logged in as ${client.user!.tag}`);
  },
};
