import { defineCommand } from "../../utils/command/Command";
import { checkWhitelistGuild } from "../../utils/mc-server/checkGuild";
import { nameStyle, whitelist } from "./_group";

export default defineCommand<{ name: string }>({
  name: "add",
  description: "Allow a player to join the Minecraft server",
  options: [{ name: "name", description: "The name of the player in Minecraft", required: true }],
  permission: "ManageGuild",
  before: checkWhitelistGuild,
  run: (context) => whitelist.add(context.options.name.trim(), nameStyle(context)),
});
