import { escapeMarkdown, userMention } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { checkWhitelistGuild } from "../../utils/mc-server/checkGuild";
import { nameStyle, whitelist } from "./_group";
import { RequestOptions, checkRequest, linkOf, links, requestOptions, takenBy } from "./_links";

export default defineCommand<RequestOptions>({
  name: "approve",
  description: "Accept a request to join: links the player to the user and adds it to the whitelist",
  options: requestOptions,
  guild: true,
  surfaces: ["discord"],
  permission: "ManageGuild",
  // Another user may have got the player since it was asked for
  before: async (context) => (await checkRequest(context)) ?? takenBy(context.guildId, linkOf(context.options)),
  async run(context) {
    const { guildId, options } = context;
    const link = linkOf(options);
    const old = links().playerOf(guildId, link.userId);
    links().approve(guildId, link);

    const lines = [`${userMention(link.userId)} is now linked to **${escapeMarkdown(link.player)}**.`];
    const refused = await checkWhitelistGuild(context);
    // The server changes its list only while it runs a world of this guild
    lines.push(
      refused
        ? `Not in the whitelist yet: ${refused}. Start a world of this server, then press the button.`
        : await whitelist.add(link.player, nameStyle(context))
    );
    if (old && old.toLowerCase() !== link.player.toLowerCase()) {
      lines.push(`${escapeMarkdown(old)}, their player before, is no longer linked. The whitelist keeps it.`);
    }

    const listed = whitelist.info(guildId).players.some((name) => name.toLowerCase() === link.player.toLowerCase());
    return {
      description: lines.join("\n"),
      buttons: listed ? [] : [{ label: "Add to the whitelist", command: `mc-whitelist add ${link.player}` }],
    };
  },
});
