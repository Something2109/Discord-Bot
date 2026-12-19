import { ChatInputCommandInteraction, Client } from "discord.js";

/**
 * Where a command can be run from.
 */
type Surface = "discord" | "cli";

type OptionType = "string" | "number" | "integer" | "boolean" | "user";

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
  /** The values to choose from, they can depend on the guild and the surface. */
  choices?: (
    guildId: string | undefined,
    surface: Surface
  ) => { name: string; value: string }[];
}

type OptionValue = string | number | boolean | undefined;
type OptionValues = { [name: string]: OptionValue };

/**
 * A reply that both Discord (as an embed) and the CLI (as text) can show.
 */
interface Reply {
  description: string;
  title?: string;
  url?: string;
  fields?: { name: string; value: string }[];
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
  /** Only set when the command comes from Discord. */
  interaction?: ChatInputCommandInteraction;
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
  commands: AnyCommand[];
}

/**
 * The information of a group, exported by the `_group` file of its folder.
 */
type GroupInfo = Omit<Group, "name" | "commands">;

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
  OptionSpec,
  OptionValue,
  OptionValues,
  Reply,
  Result,
  Context,
  GuildContext,
  Command,
  GuildCommand,
  AnyCommand,
  Group,
  GroupInfo,
  defineCommand,
  defineGroup,
  isGroup,
  supports,
};
