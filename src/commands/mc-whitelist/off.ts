import { defineCommand } from "../../utils/command/Command";
import { checkWhitelistGuild } from "../../utils/mc-server/checkGuild";
import { whitelist } from "./_group";

export default defineCommand({
  name: "off",
  description: "Let everyone join the Minecraft server",
  // One admin must not open the server to strangers, nor the panel turn off the list of another guild
  surfaces: ["cli", "web"],
  permission: "ManageGuild",
  before: checkWhitelistGuild,
  run: () => whitelist.turn(false),
});
