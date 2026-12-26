import { defineCommand } from "../../utils/command/Command";
import { describeWeek } from "../../utils/summary/describeWeek";
import { startOf } from "../../utils/words/period";

export default defineCommand({
  name: "show",
  description: "Show the summary of the last week",
  guild: true,
  run: ({ guildId, source }) =>
    describeWeek(guildId, startOf("week", new Date()), source === "discord") ??
    "Nobody played Minecraft or said a tracked word last week",
});
