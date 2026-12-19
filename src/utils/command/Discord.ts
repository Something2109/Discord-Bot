import {
  AutocompleteInteraction,
  BaseMessageOptions,
  ChatInputCommandInteraction,
  PermissionFlagsBits,
} from "discord.js";
import { Updater } from "../Updater";
import {
  AnyCommand,
  Context,
  OptionValues,
  Result,
  isGroup,
} from "./Command";
import { CommandRegistry } from "./Registry";

/**
 * Turn a result into a Discord message: an embed for a reply object
 * or a command of a group with a title, else a plain message.
 */
function render(result: Result, title?: string): BaseMessageOptions {
  if (typeof result === "string") {
    if (!title) return { content: result };
    result = { description: result };
  }

  return new Updater(title ?? "").message({
    title: result.title ?? title,
    description: result.description,
    url: result.url,
    field: result.fields,
  });
}

/**
 * Read the option values of the command from the interaction.
 */
function readOptions(
  command: AnyCommand,
  interaction: ChatInputCommandInteraction
): OptionValues {
  const values: OptionValues = {};

  for (const { name, type = "string" } of command.options ?? []) {
    const options = interaction.options;
    const value =
      type === "string"
        ? options.getString(name)
        : type === "number"
        ? options.getNumber(name)
        : type === "integer"
        ? options.getInteger(name)
        : type === "boolean"
        ? options.getBoolean(name)
        : options.getUser(name)?.id;
    values[name] = value ?? undefined;
  }
  return values;
}

/**
 * Find the command of a slash command interaction.
 * @returns The command and the title of its group, or undefined if none matches.
 */
function find(
  interaction: ChatInputCommandInteraction | AutocompleteInteraction
) {
  const entry = CommandRegistry.get(interaction.commandName, "discord");
  if (!entry) return undefined;
  if (!isGroup(entry)) return { command: entry };

  const name = interaction.options.getSubcommand(false);
  const command = CommandRegistry.subcommands(entry, "discord").find(
    (command) => command.name === name
  );
  return command ? { command, title: entry.title } : undefined;
}

/**
 * Run the command of a slash command interaction and reply with its result.
 * @returns False if no command matches the interaction.
 */
async function runDiscordCommand(interaction: ChatInputCommandInteraction) {
  const found = find(interaction);
  if (!found) return false;
  const { command, title } = found;

  await interaction.deferReply();

  if (command.guild && !interaction.inGuild()) {
    await interaction.editReply(
      render("This command only works in a server", title)
    );
    return true;
  }

  if (
    command.permission &&
    !interaction.memberPermissions?.has(PermissionFlagsBits[command.permission])
  ) {
    await interaction.editReply(
      render(`You need the ${command.permission} permission to do this`, title)
    );
    return true;
  }

  const context: Context = {
    source: "discord",
    client: interaction.client,
    options: readOptions(command, interaction),
    guildId: interaction.guildId ?? undefined,
    interaction,
  };

  // The guild is checked above for the guild commands
  const run = command as AnyCommand & {
    before?: (context: Context) => Promise<Result | void>;
    run: (context: Context) => Promise<Result> | Result;
  };
  const result = (await run.before?.(context)) ?? (await run.run(context));

  await interaction.editReply(render(result, title));
  return true;
}

/**
 * Answer an autocomplete interaction with the suggestions of the option being typed.
 */
async function runAutocomplete(interaction: AutocompleteInteraction) {
  const focused = interaction.options.getFocused(true);
  const spec = find(interaction)?.command.options?.find(
    (option) => option.name === focused.name
  );

  const choices =
    (await spec?.autocomplete?.({
      source: "discord",
      guildId: interaction.guildId ?? undefined,
      typed: String(focused.value),
    })) ?? [];

  // Discord shows at most 25 choices, with names of at most 100 characters
  await interaction.respond(
    choices.slice(0, 25).map(({ name, value }) => ({
      name: name.slice(0, 100),
      value,
    }))
  );
}

export { runDiscordCommand, runAutocomplete, render };
