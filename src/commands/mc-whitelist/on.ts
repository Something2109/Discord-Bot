import { defineCommand } from "../../utils/command/Command";
import { checkGuild } from "../../utils/mc-server/checkGuild";
import { whitelist } from "./_group";

export default defineCommand({
  name: "on",
  description: "Only let the players of the whitelist join",
  permission: "ManageGuild",
  before: checkGuild,
  run: () => whitelist.turn(true),
});
