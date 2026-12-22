import { Events, BaseInteraction, MessageFlags } from "discord.js";
import { CustomClient } from "../utils/Client";
import {
  componentLine,
  runAutocomplete,
  runComponent,
  runDiscordCommand,
} from "../utils/command/Discord";

/** Log that the user could not be told of an error. */
const unsent = (interaction: BaseInteraction) => (error: unknown) =>
  (interaction.client as CustomClient).logger.error(error, "Cannot answer the interaction");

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
        await interaction.respond([]).catch(unsent(interaction));
      });
      return;
    }
    if (interaction.isButton() || interaction.isStringSelectMenu()) {
      const line = componentLine(interaction)?.line;
      if (!line) return; // A component handled somewhere else

      const client = interaction.client as CustomClient;
      const user = interaction.user.displayName;
      const guild = interaction.guild?.name ?? "direct message";
      client.logger.log(`Executing ${line} clicked by ${user} in ${guild}.`);

      try {
        await runComponent(interaction);
      } catch (error) {
        client.logger.error(error, `Error executing ${line}`);
        const reply = {
          content: `Error executing ${line}`,
          flags: MessageFlags.Ephemeral,
        } as const;
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp(reply).catch(unsent(interaction));
        } else {
          await interaction.reply(reply).catch(unsent(interaction));
        }
      }
      return;
    }
    if (!interaction.isChatInputCommand()) return;

    const client = interaction.client as CustomClient;
    const name = [
      interaction.commandName,
      interaction.options.getSubcommandGroup(false),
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
        await interaction.editReply(reply).catch(unsent(interaction));
      } else {
        await interaction.reply(reply).catch(unsent(interaction));
      }
    }
  },
};
