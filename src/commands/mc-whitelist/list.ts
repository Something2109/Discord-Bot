import { escapeMarkdown } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { whitelist } from "./_group";
import { listText } from "./_list";

export default defineCommand({
  name: "list",
  description: "Show the players in the whitelist, and if it is on",
  run: ({ source }) => listText(whitelist.info(), source === "discord" ? escapeMarkdown : undefined),
});
