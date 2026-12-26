import { escapeMarkdown, userMention } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { RequestOptions, checkRequest, links, requestOptions } from "./_links";

export default defineCommand<RequestOptions>({
  name: "refuse",
  description: "Refuse a request to join",
  options: requestOptions,
  guild: true,
  surfaces: ["discord"],
  permission: "ManageGuild",
  before: checkRequest,
  run({ guildId, options: { user, name } }) {
    links().refuse(guildId, user);
    return `Refused the request of ${userMention(user)} to join as ${escapeMarkdown(name)}`;
  },
});
