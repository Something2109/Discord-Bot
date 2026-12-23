import type { Client } from "discord.js";
import { defineCommand } from "../../../utils/command/Command";
import { Database } from "../../../utils/database/Database";
import { findTarget, guildTargets, nameTargets } from "../../../utils/discord/targets";
import { noGuildData, wordRules } from "../_group";
import { showTarget, suggestTargets } from "./_group";

const exempt = (client?: Client, guildId?: string) =>
  nameTargets(Database.get(guildId)?.wordRules.exempt() ?? [], guildTargets(client, guildId));

export default defineCommand<{ target: string }>({
  name: "remove",
  description: "Count an exempt channel or role again",
  options: [
    {
      name: "target",
      description: "The channel or role in exempt list",
      required: true,
      autocomplete: (query) => suggestTargets(exempt(query.client, query.guildId), query),
    },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const rules = wordRules(context);
    if (!rules) return noGuildData;

    // The saved ones first: a deleted channel is only known there
    const { client, guildId, options } = context;
    const saved = findTarget(options.target, exempt(client, guildId));
    const target = typeof saved === "string" ? findTarget(options.target, guildTargets(client, guildId)) : saved;
    if (typeof target === "string") return target;

    const shown = showTarget(target, context);
    return rules.removeExempt(target) ? `${shown} is counted again.` : `${shown} is not exempt.`;
  },
});
