import { defineCommand } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";

export default defineCommand({
  name: "off",
  description: "Stop posting the summary of the week",
  guild: true,
  permission: "ManageGuild",
  run: ({ guildId }) =>
    Database.weeklySummaries.remove(guildId)
      ? "The summary of the week is no longer posted"
      : "No channel gets the summary of the week",
});
