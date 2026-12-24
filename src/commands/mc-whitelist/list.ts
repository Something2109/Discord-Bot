import { defineCommand } from "../../utils/command/Command";
import { isGuildId } from "../../utils/mc-server/world/worldId";
import { listGuild, nameStyle, whitelist } from "./_group";
import { listText } from "./_list";

export default defineCommand({
  name: "list",
  description: "Show the players in the whitelist, and if it is on",
  run(context) {
    const guildId = listGuild(context);
    if (context.source === "cli" && !isGuildId(guildId ?? "")) {
      return "The Minecraft server has no world of a server yet: start one to see its whitelist";
    }
    if (!guildId) return "Choose a server first";
    return listText(whitelist.info(guildId), nameStyle(context));
  },
});
