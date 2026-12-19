import { Events, BaseInteraction } from "discord.js";
import { CustomClient } from "../utils/Client";
import {
  runAutocomplete,
  runDiscordCommand,
} from "../utils/command/Discord";

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction: BaseInteraction) {
    if (interaction.isAutocomplete()) {
      // Suggestions are best effort: on error, show none and log it
      await runAutocomplete(interaction).catch(async (error) => {
        (interaction.client as CustomClient).logger.error(
          error,
          `Cannot suggest values for ${interaction.commandName}`
        );
        await interaction.respond([]).catch(() => {});
      });
      return;
    }
    if (!interaction.isChatInputCommand()) return;

    const client = interaction.client as CustomClient;
    const name = [
      interaction.commandName,
      interaction.options.getSubcommand(false),
    ]
      .filter(Boolean)
      .join(" ");
    const user = interaction.user.displayName;
    const guild = interaction.guild?.name ?? "direct message";

    client.logger.log(`Executing ${name} sent by ${user} in ${guild}.`);

    try {
      if (!(await runDiscordCommand(interaction))) {
        client.logger.warn(`Cannot find the command ${name}.`);
        await interaction.reply(`Unknown command ${name}`);
      }
    } catch (error) {
      client.logger.error(error, `Error executing ${name}`);

      const reply = `Error executing ${name}`;
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply(reply).catch(() => {});
      } else {
        await interaction.reply(reply).catch(() => {});
      }
    }
  },
};
