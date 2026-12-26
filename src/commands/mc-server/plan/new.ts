import { PermissionFlagsBits } from "discord.js";
import { defineCommand } from "../../../utils/command/Command";
import { refusal } from "../../../utils/command/Discord";
import { guildScope } from "../../../utils/mc-server/world/guildScope";
import { readPlanTime } from "../../../utils/plans/planTime";
import { worlds } from "../_group";
import start from "../start";
import { planReply, plans } from "./_group";

const MAX_PLANS = 10;

export default defineCommand<{ time: string; world?: string }>({
  name: "new",
  description: "Choose when to play: the server starts and the players are called at that time",
  options: [
    { name: "time", description: "Like 20:00, 20h30 or 28/12 20:00, in the time of the bot", required: true },
    {
      name: "world",
      description: "The world to play, the last one if empty",
      autocomplete: (query) => worlds.suggest(query.typed, guildScope(query)),
    },
  ],
  guild: true,
  surfaces: ["discord"],
  run(context) {
    const { guildId, options, source } = context;
    const interaction = context.interaction!;
    // It starts the server later, so only for who may do it now
    const refused = refusal(start, interaction, "mc-server.start");
    if (refused) return refused;

    const send = interaction.channel?.isThread()
      ? PermissionFlagsBits.SendMessagesInThreads
      : PermissionFlagsBits.SendMessages;
    if (!interaction.appPermissions.has([PermissionFlagsBits.ViewChannel, send, PermissionFlagsBits.EmbedLinks])) {
      return "The bot needs to see this channel, send messages and embed links in it first";
    }

    const time = readPlanTime(options.time);
    if (typeof time === "string") return time;
    const world = options.world ? worlds.find(options.world, guildId) : undefined;
    if (typeof world === "string") return world;
    if (plans().list(guildId).length >= MAX_PLANS) return `A server has at most ${MAX_PLANS} plans, cancel one first`;

    const { id } = plans().add({
      guildId,
      channelId: interaction.channelId,
      authorId: interaction.user.id,
      world: world?.id ?? "",
      time: time.getTime(),
    });
    return planReply({ ...context, source, options: { number: id } });
  },
});
