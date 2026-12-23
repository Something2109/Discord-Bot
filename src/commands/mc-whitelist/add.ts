import { defineCommand } from "../../utils/command/Command";
import { checkGuild } from "../../utils/mc-server/checkGuild";
import { whitelist } from "./_group";

export default defineCommand<{ name: string }>({
  name: "add",
  description: "Allow a player to join the Minecraft server",
  options: [{ name: "name", description: "The name of the player in Minecraft", required: true }],
  permission: "ManageGuild",
  before: checkGuild,
  run: ({ options }) => whitelist.add(options.name.trim()),
});
