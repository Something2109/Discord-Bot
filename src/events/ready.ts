import { Events, Client } from "discord.js";
import { CustomClient } from "../utils/Client";
import { connectChat } from "../utils/mc-server/instance";

module.exports = {
  name: Events.ClientReady,
  once: true,
  execute(client: Client) {
    connectChat(client);
    const customClient = client as CustomClient;
    customClient.logger.log(`Ready! Logged in as ${client.user!.tag}`);
  },
};
