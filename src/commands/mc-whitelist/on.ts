import { defineCommand } from "../../utils/command/Command";
import { checkWhitelistGuild } from "../../utils/mc-server/checkGuild";
import { whitelist } from "./_group";

export default defineCommand({
  name: "on",
  description: "Only let the players of the whitelist join",
  permission: "ManageGuild",
  before: checkWhitelistGuild,
  run: () => whitelist.turn(true),
});
