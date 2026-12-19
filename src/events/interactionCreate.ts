import { Events, BaseInteraction } from "discord.js";
import { CustomClient } from "../utils/Client";
import { runDiscordCommand } from "../utils/command/Discord";

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction: BaseInteraction) {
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
