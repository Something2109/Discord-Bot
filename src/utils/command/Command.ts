import {
  ChatInputCommandInteraction,
  Client,
  Message,
  MessageComponentInteraction,
  PermissionFlagsBits,
} from "discord.js";

/**
 * Where a command can be run from.
 */
/** Where a command runs: the console and the web panel are the bot owner. */
type Surface = "discord" | "cli" | "web";

type OptionType = "string" | "number" | "integer" | "boolean" | "user";

/**
 * A Discord permission, like "ManageGuild".
 */
type Permission = keyof typeof PermissionFlagsBits;

type Choice = { name: string; value: string };

/**
 * What an option suggests its values from.
 */
interface AutocompleteQuery {
  source: Surface;
  guildId?: string;
  /** What the user has typed so far. */
  typed: string;
}

/**
 * An option of a command, declared once and turned into
 * a slash command option for Discord and a positional argument for the CLI.
 */
interface OptionSpec {
  name: string;
  description: string;
  /** The value type, a string by default. A user is given as its id. */
  type?: OptionType;
  required?: boolean;
  /**
   * Suggest values while the user types: the Discord autocomplete,
   * and the Tab completion in the console. Only for string options.
   */
  autocomplete?: (query: AutocompleteQuery) => Choice[] | Promise<Choice[]>;
}

type OptionValue = string | number | boolean | undefined;
type OptionValues = { [name: string]: OptionValue };

type ButtonStyle = "primary" | "secondary" | "success" | "danger";

/**
 * A button running a command when clicked, like "music skip".
 * The command runs as if the user who clicked had typed it.
 */
interface Button {
  label: string;
  /** The command line to run, with its options: "mc-server start survival". */
  command: string;
  style?: ButtonStyle;
  disabled?: boolean;
  /**
   * Send the result as a new message instead of
   * replacing the message of the button.
   */
  newMessage?: boolean;
}

/**
 * A menu running a command with the chosen value as its last option.
 */
interface SelectMenu {
  placeholder: string;
  /** The command line the value is added to: "mc-server start". */
  command: string;
  /** At most 25 choices are shown on Discord. */
  choices: Choice[];
  newMessage?: boolean;
}

/**
 * A reply that both Discord (as an embed) and the CLI (as text) can show.
 */
interface Reply {
  description: string;
  title?: string;
  url?: string;
  fields?: { name: string; value: string }[];
  /** Buttons under the message, 5 per row. Shown as commands on the CLI. */
  buttons?: Button[];
  /** A menu under the message, shown as a command and its choices on the CLI. */
  select?: SelectMenu;
  /**
   * Called with the Discord message once sent, to edit it later,
   * like a panel kept up to date.
   */
  onSent?: (message: Message) => void;
}

type Result = string | Reply;

/**
 * What a command gets when it runs.
 */
interface Context<Options extends OptionValues = OptionValues> {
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
}

/**
 * A context where the guild is known, given to the commands with `guild: true`.
 */
type GuildContext<Options extends OptionValues = OptionValues> =
  Context<Options> & { guildId: string };

interface BaseCommand {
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
}

interface Command<Options extends OptionValues = OptionValues>
  extends BaseCommand {
  /** True if the command needs a guild to run in. */
  guild?: false;
  /** Runs first. Returning a result stops the command with that reply. */
  before?: (context: Context<Options>) => Promise<Result | void>;
  run: (context: Context<Options>) => Promise<Result> | Result;
}

interface GuildCommand<Options extends OptionValues = OptionValues>
  extends BaseCommand {
  guild: true;
  before?: (context: GuildContext<Options>) => Promise<Result | void>;
  run: (context: GuildContext<Options>) => Promise<Result> | Result;
}

type AnyCommand = Command<any> | GuildCommand<any>;

/**
 * A command with subcommands, made from a folder of command files.
 */
interface Group {
  name: string;
  description: string;
  /** The title of the embeds of its replies on Discord. */
  title?: string;
  /** A command of a subgroup has a name of two words, like "reply add". */
  commands: AnyCommand[];
  /** The descriptions of the subgroups, by name. */
  subgroups?: { [name: string]: string };
}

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
};
