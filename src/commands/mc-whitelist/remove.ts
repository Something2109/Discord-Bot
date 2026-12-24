import { defineCommand } from "../../utils/command/Command";
import { checkWhitelistGuild } from "../../utils/mc-server/checkGuild";
import { nameStyle, suggestPlayers, whitelist } from "./_group";

export default defineCommand<{ name: string }>({
  name: "remove",
  description: "Remove a player from the whitelist",
  options: [
    {
      name: "name",
      description: "The name of the player in Minecraft",
      required: true,
      autocomplete: suggestPlayers,
    },
  ],
  permission: "ManageGuild",
  before: checkWhitelistGuild,
  run: (context) => whitelist.remove(context.options.name.trim(), nameStyle(context)),
});
