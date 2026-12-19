import { userMention } from "discord.js";
import { defineCommand } from "../../utils/command/Command";

export default defineCommand<{ target?: string }>({
  name: "user",
  description: "Fuck a user",
  options: [{ name: "target", description: "The user", type: "user" }],
  surfaces: ["discord"],
  run: ({ options, interaction }) =>
    options.target
      ? `Fuck ${userMention(options.target)}`
      : `Go fuck yourself, ${interaction!.user}`,
});
