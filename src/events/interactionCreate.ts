import { Events, BaseInteraction } from "discord.js";
import { CustomClient } from "../utils/Client";
import { CommandLoader } from "../utils/controller/Loader";

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction: BaseInteraction) {
    if (interaction.isChatInputCommand()) {
      const commandName = interaction.commandName;

      const client = interaction.client as CustomClient;
      const user = interaction.user.displayName;
      const guild = interaction.guild?.name ?? "direct message";

      const command = CommandLoader.discord.get(commandName);
      if (!command) {
        client.logger.log(`Cannot find the command ${commandName}.`);
        return;
      }

      client.logger.log(
        `Executing ${commandName} sent by ${user} in ${guild}.`
      );

      try {
        await command.execute(interaction);
      } catch (error) {
        client.logger.error(error);

        const reply = `Error executing ${commandName}`;
        if (interaction.deferred || interaction.replied) {
          await interaction.editReply(reply).catch(() => {});
        } else {
          await interaction.reply(reply).catch(() => {});
        }
      }
    }
  },
};
