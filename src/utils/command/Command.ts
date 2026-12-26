import {
  ChatInputCommandInteraction,
  Client,
  Message,
  MessageComponentInteraction,
  PermissionFlagsBits,
} from "discord.js";
import type { Button, ButtonStyle, Choice, ReplyMessage } from "../web/types";

/**
 * Where a command can be run from.
 */
/** Where a command runs: the console and the web panel are the bot owner. */
type Surface = "discord" | "cli" | "web";

type OptionType = "string" | "number" | "integer" | "boolean" | "user" | "attachment";

/**
 * A Discord permission, like "ManageGuild".
 */
type Permission = keyof typeof PermissionFlagsBits;

/**
 * What an option suggests its values from.
 */
type AutocompleteQuery = {
  source: Surface;
  client?: Client;
  guildId?: string;
  /** What the user has typed so far. */
  typed: string;
  /** The values of the options already filled in. */
  given: { [name: string]: string };
};

/**
 * An option of a command, declared once and turned into
 * a slash command option for Discord and a positional argument for the CLI.
 */
type OptionSpec = {
  name: string;
  description: string;
  /**
   * The value type, a string by default. A user is given as its id, and an attachment as the link
   * of the file, which expires. Only Discord can attach one: the other surfaces do not have the option.
   */
  type?: OptionType;
  required?: boolean;
  /**
   * Only for the last option, a string: taken from a typed line as it is,
   * for a text whose quotes and spaces mean something.
   */
  raw?: boolean;
  /**
   * Suggest values while the user types: the Discord autocomplete,
   * and the Tab completion in the console. Only for string options.
   */
  autocomplete?: (query: AutocompleteQuery) => Choice[] | Promise<Choice[]>;
};

type OptionValue = string | number | boolean | undefined;
type OptionValues = { [name: string]: OptionValue };

/**
 * A reply that both Discord (as an embed) and the CLI (as text) can show.
 */
type Reply = ReplyMessage & {
  /**
   * Called with the Discord message once sent, to edit it later,
   * like a panel kept up to date.
   */
  onSent?: (message: Message) => void;
};

type Result = string | Reply;

/**
 * What a command gets when it runs.
 */
type Context<Options extends OptionValues = OptionValues> = {
  source: Surface;
  client: Client;
  options: Options;
  /** The guild the command is for: where it was sent on Discord, the selected one on the CLI. */
  guildId?: string;
  /**
   * Only set when the command comes from Discord:
   * a slash command, or a button or menu of a reply.
   */
  interaction?: ChatInputCommandInteraction | MessageComponentInteraction;
};

/**
 * A context where the guild is known, given to the commands with `guild: true`.
 */
type GuildContext<Options extends OptionValues = OptionValues> =
  Context<Options> & { guildId: string };

type BaseCommand = {
  name: string;
  description: string;
  options?: OptionSpec[];
  /** Where the command can be run from, both by default. */
  surfaces?: Surface[];
  /**
   * The Discord permission needed to run it. The console is not checked,
   * whoever runs the bot has every permission.
   */
  permission?: Permission;
};

type Command<Options extends OptionValues = OptionValues> = BaseCommand & {
  /** True if the command needs a guild to run in. */
  guild?: false;
  /** Runs first. Returning a result stops the command with that reply. */
  before?: (context: Context<Options>) => Promise<Result | void>;
  run: (context: Context<Options>) => Promise<Result> | Result;
};

type GuildCommand<Options extends OptionValues = OptionValues> = BaseCommand & {
  guild: true;
  before?: (context: GuildContext<Options>) => Promise<Result | void>;
  run: (context: GuildContext<Options>) => Promise<Result> | Result;
};

type AnyCommand = Command<any> | GuildCommand<any>;

/**
 * A command with subcommands, made from a folder of command files.
 */
type Group = {
  name: string;
  description: string;
  /** The title of the embeds of its replies on Discord. */
  title?: string;
  /** A command of a subgroup has a name of two words, like "reply add". */
  commands: AnyCommand[];
  /** The descriptions of the subgroups, by name. */
  subgroups?: { [name: string]: string };
};

/**
 * The information of a group, exported by the `_group` file of its folder.
 */
type GroupInfo = Omit<Group, "name" | "commands" | "subgroups">;

/**
 * Declare a command. Only gives the types, the object is returned as is.
 */
function defineCommand<Options extends OptionValues = {}>(
  command: Command<Options>
): Command<Options>;
function defineCommand<Options extends OptionValues = {}>(
  command: GuildCommand<Options>
): GuildCommand<Options>;
function defineCommand(command: AnyCommand) {
  return command;
}

function defineGroup(info: GroupInfo): GroupInfo {
  return info;
}

function isGroup(entry: AnyCommand | Group): entry is Group {
  return "commands" in entry;
}

/** The options that can be typed in a line, as a file can only be attached on Discord. */
function typedOptions(options: OptionSpec[] = []) {
  return options.filter(({ type }) => type !== "attachment");
}

function supports(command: { surfaces?: Surface[] }, surface: Surface) {
  return !command.surfaces || command.surfaces.includes(surface);
}

export {
  Surface,
  Permission,
  Choice,
  AutocompleteQuery,
  OptionSpec,
  OptionValues,
  Reply,
  Result,
  Button,
  ButtonStyle,
  Context,
  GuildContext,
  Command,
  AnyCommand,
  Group,
  GroupInfo,
  defineCommand,
  defineGroup,
  isGroup,
  supports,
  typedOptions,
};
