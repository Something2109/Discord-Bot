import { defineCommand } from "../../utils/command/Command";
import { whitelist } from "./_group";

export default defineCommand({
  name: "off",
  description: "Let everyone join the Minecraft server",
  // The list is shared by every guild: one admin must not open the server to strangers
  surfaces: ["cli", "web"],
  permission: "ManageGuild",
  run: () => whitelist.turn(false),
});
