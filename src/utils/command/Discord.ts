import {
  AutocompleteInteraction,
  BaseMessageOptions,
  ButtonInteraction,
  ChatInputCommandInteraction,
  Message,
  MessageComponentInteraction,
  MessageFlags,
  PermissionFlagsBits,
  StringSelectMenuInteraction,
} from "discord.js";
import { LIMITS, Updater, cut } from "../Updater";
import {
  AnyCommand,
  Context,
  OptionValues,
  Result,
  isGroup,
} from "./Command";
import { readOptions as readCliOptions, tokenize } from "./Cli";
import { buildRows, decodeId, withValue } from "./Components";
import { CommandRegistry } from "./Registry";
import { CommandRules } from "./Rules";

/**
 * Turn a result into a Discord message: an embed for a reply object
 * or a command of a group with a title, else a plain message.
 */
function render(result: Result, title?: string): BaseMessageOptions {
  if (typeof result === "string") {
    if (!title) return { content: cut(result, LIMITS.content), embeds: [], components: [] };
    result = { description: result };
  }

  return new Updater(title ?? "").message({
    title: result.title ?? title,
    description: result.description,
    url: result.url,
    field: result.fields,
    components: buildRows(result),
  });
}

/**
 * The reason the user of the interaction cannot run the command, if any.
 * The roles a guild gives to the command replace its permission.
 * @param code The code of the command, like "music.skip".
 */
function refusal(
  command: AnyCommand,
  interaction: ChatInputCommandInteraction | MessageComponentInteraction | AutocompleteInteraction,
  code: string
): string | undefined {
  if (command.guild && !interaction.inGuild()) {
    return "This command only works in a server";
  }

  const rule = CommandRules.find(interaction.guildId ?? undefined, code);
  if (!rule.enabled) return `${code} is turned off in this server`;
  if (rule.roles) {
    const roles = interaction.member?.roles;
    const has = Array.isArray(roles) ? roles : [...(roles?.cache.keys() ?? [])];
    const admin = interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);
    return admin || has.some((role) => rule.roles!.includes(role))
      ? undefined
      : `${code} needs one of the roles ${rule.roles.map((role) => `<@&${role}>`).join(", ")}`;
  }

  if (
    command.permission &&
    !interaction.memberPermissions?.has(PermissionFlagsBits[command.permission])
  ) {
    return `You need the ${command.permission} permission to do this`;
  }
}

type Runnable = AnyCommand & {
  before?: (context: Context) => Promise<Result | void>;
  run: (context: Context) => Promise<Result> | Result;
};

/**
 * Run the command: its check first, then the command itself.
 */
async function execute(command: AnyCommand, context: Context): Promise<Result> {
  // The guild is checked before for the guild commands
  const run = command as Runnable;
  return (await run.before?.(context)) ?? (await run.run(context));
}

/**
 * Give the sent message to the reply that asked for it.
 */
function sent(result: Result, message: Message) {
  if (typeof result !== "string") result.onSent?.(message);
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
        : type === "attachment"
        ? options.getAttachment(name)?.url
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
  if (!isGroup(entry)) return { command: entry, code: entry.name };

  const name = [
    interaction.options.getSubcommandGroup(false),
    interaction.options.getSubcommand(false),
  ]
    .filter(Boolean)
    .join(" ");
  const command = CommandRegistry.subcommands(entry, "discord").find(
    (command) => command.name === name
  );
  return command
    ? { command, title: entry.title, code: CommandRegistry.code(entry, command) }
    : undefined;
}

/**
 * Run the command of a slash command interaction and reply with its result.
 * @returns False if no command matches the interaction.
 */
async function runDiscordCommand(interaction: ChatInputCommandInteraction) {
  const found = find(interaction);
  if (!found) return false;
  const { command, title, code } = found;

  await interaction.deferReply();

  const refused = refusal(command, interaction, code);
  if (refused) {
    await interaction.editReply(render(refused, title));
    return true;
  }

  const result = await execute(command, {
    source: "discord",
    client: interaction.client,
    options: readOptions(command, interaction),
    guildId: interaction.guildId ?? undefined,
    interaction,
  });

  sent(result, await interaction.editReply(render(result, title)));
  return true;
}

/**
 * Find the Discord command of a command line, like "music skip 2".
 * @returns The command, the title of its group and the words left.
 */
function findLine(line: string) {
  const [name, ...args] = tokenize(line);
  const entry = name ? CommandRegistry.get(name, "discord") : undefined;
  if (!entry) return undefined;
  if (!isGroup(entry)) return { command: entry, args, code: entry.name, title: undefined };

  const found = CommandRegistry.match(entry, "discord", args);
  return found
    ? { ...found, title: entry.title, code: CommandRegistry.code(entry, found.command) }
    : undefined;
}

/**
 * The command line a button or menu runs, with the chosen value of a menu.
 * @returns Undefined for a component not made by the commands.
 */
function componentLine(
  interaction: ButtonInteraction | StringSelectMenuInteraction
) {
  const action = decodeId(interaction.customId);
  if (!action) return undefined;
  const line = interaction.isStringSelectMenu()
    ? withValue(action.command, interaction.values[0] ?? "")
    : action.command;
  return { line, newMessage: action.newMessage };
}

/** How long a check may take before the click is acknowledged: Discord drops it after 3 seconds. */
const SLOW_CHECK = 1500;

/**
 * Run the command of a clicked button or a chosen menu value, as if the
 * user had typed it. The result replaces the message of the component,
 * or comes as a new message if the component asks for it.
 * @param slowCheck How long the check may take before the click is acknowledged, shorter in the tests.
 * @returns False if the component was not made by the commands.
 */
async function runComponent(
  interaction: ButtonInteraction | StringSelectMenuInteraction,
  slowCheck = SLOW_CHECK
) {
  const action = componentLine(interaction);
  if (!action) return false;

  // Only the user who clicked sees why it cannot run
  const refuse = (content: string) =>
    interaction.reply({ content, flags: MessageFlags.Ephemeral });

  const found = findLine(action.line);
  if (!found) {
    await refuse(`The command "${action.line}" does not exist anymore`);
    return true;
  }
  const { command, title, args, code } = found;

  const refused = refusal(command, interaction, code);
  if (refused) {
    await refuse(refused);
    return true;
  }

  const options = readCliOptions(command.options, args);
  if (typeof options === "string") {
    await refuse(options);
    return true;
  }

  const context: Context = {
    source: "discord",
    client: interaction.client,
    options,
    guildId: interaction.guildId ?? undefined,
    interaction,
  };

  // A check refusing, like a user out of the voice channel, is told to the
  // user who clicked, instead of replacing the message of everyone
  const run = command as Runnable;
  let acknowledged: Promise<unknown> | undefined;
  const timer = setTimeout(() => {
    acknowledged = interaction.deferUpdate();
    // Thrown by the await below, once the check is done
    acknowledged.catch(() => undefined);
  }, slowCheck);
  let checked: Result | void;
  try {
    checked = await run.before?.(context);
  } finally {
    clearTimeout(timer);
  }
  await acknowledged;

  if (checked) {
    const { content, embeds } = render(checked, title);
    const refusal = { content, embeds, flags: MessageFlags.Ephemeral } as const;
    await (acknowledged ? interaction.followUp(refusal) : interaction.reply(refusal));
    return true;
  }

  if (!acknowledged) await (action.newMessage ? interaction.deferReply() : interaction.deferUpdate());

  const result = await run.run(context);
  const message = render(result, title);
  if (acknowledged && action.newMessage) {
    sent(result, await interaction.followUp(message));
    return true;
  }
  const edited = await interaction.editReply({
    // Clear what the new message does not have
    content: message.content ?? null,
    embeds: message.embeds ?? [],
    components: message.components ?? [],
  });
  sent(result, edited);
  return true;
}

/**
 * Answer an autocomplete interaction with the suggestions of the option being typed.
 */
async function runAutocomplete(interaction: AutocompleteInteraction) {
  const focused = interaction.options.getFocused(true);
  const found = find(interaction);
  // The suggestions may name what the user cannot see, like a private channel
  if (!found || refusal(found.command, interaction, found.code)) {
    await interaction.respond([]);
    return;
  }
  const options = found.command.options ?? [];
  const spec = options.find((option) => option.name === focused.name);

  const choices =
    (await spec?.autocomplete?.({
      source: "discord",
      client: interaction.client,
      guildId: interaction.guildId ?? undefined,
      typed: String(focused.value),
      given: Object.fromEntries(
        options.map(({ name }) => [name, String(interaction.options.get(name)?.value ?? "")])
      ),
    })) ?? [];

  // Discord shows at most 25 choices, with names of at most 100 characters
  await interaction.respond(
    choices.slice(0, 25).map(({ name, value }) => ({
      name: name.slice(0, 100),
      // Discord refuses text as a choice of a number
      value: spec?.type === "integer" ? Number(value) : value,
    }))
  );
}

export { runDiscordCommand, runAutocomplete, runComponent, componentLine, refusal, render };
