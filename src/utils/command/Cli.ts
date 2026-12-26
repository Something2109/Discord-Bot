import { Client, Guild } from "discord.js";
import ConsoleLineInterface from "../logging/Console";
import {
  AnyCommand,
  Context,
  OptionSpec,
  OptionValues,
  Result,
  Surface,
  isGroup,
  typedOptions,
} from "./Command";
import { componentsText } from "./Components";
import { CommandRegistry, Entry } from "./Registry";

/**
 * The guild the console commands are run for, chosen with the guild commands,
 * so that the guild id does not have to be typed in every command.
 */
class CliContext {
  static client?: Client;
  private static selected?: string;

  /**
   * The guilds the bot is in, sorted by name.
   */
  static get guilds(): Guild[] {
    return [...(this.client?.guilds.cache.values() ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }

  /**
   * The guild chosen by the user, or the only guild of the bot if there is one.
   */
  static get guild(): Guild | undefined {
    const guilds = this.guilds;
    const selected = guilds.find((guild) => guild.id === this.selected);
    if (selected) return selected;

    return guilds.length === 1 ? guilds[0] : undefined;
  }

  /**
   * True if the guild was chosen by the user, not picked as the only one.
   */
  static get isSelected() {
    return this.selected !== undefined && this.guild?.id === this.selected;
  }

  /**
   * Choose the guild, or clear the choice when undefined.
   */
  static select(guild?: Guild) {
    this.selected = guild?.id;
    ConsoleLineInterface.setPrompt(guild ? `${guild.name}> ` : "> ");
  }

  /**
   * Find a guild by its number in the guild list, its id or a part of its name.
   * @returns The guild, or the reason it cannot be found.
   */
  static find(query: string): Guild | string {
    const guilds = this.guilds;

    const index = Number(query);
    if (Number.isInteger(index) && index >= 1 && index <= guilds.length) {
      return guilds[index - 1];
    }

    const byId = guilds.find((guild) => guild.id === query);
    if (byId) return byId;

    const lower = query.toLowerCase();
    const exact = guilds.filter((guild) => guild.name.toLowerCase() === lower);
    if (exact.length === 1) return exact[0];

    const partial = guilds.filter((guild) =>
      guild.name.toLowerCase().includes(lower)
    );
    if (partial.length === 1) return partial[0];
    if (partial.length > 1) {
      return `More than one server matches "${query}": ${partial
        .map((guild) => guild.name)
        .join(", ")}`;
    }
    return `No server matches "${query}", see "guild list"`;
  }
}

/**
 * Split a console line into words, keeping the quoted parts together.
 */
function tokenize(line: string): string[] {
  return [...line.matchAll(TOKEN)].map((match) => match[1] ?? match[2] ?? match[3]);
}

const TOKEN = /"([^"]*)"|'([^']*)'|(\S+)/g;

/**
 * The line after its first words as it is typed, or what is in the quotes around all of it.
 */
function textAfter(line: string, words: number): string {
  const text = line.slice([...line.matchAll(TOKEN)][words].index).trimEnd();
  const left = tokenize(text);
  return left.length === 1 ? left[0] : text;
}

/**
 * The usage line of a command, like "add <url>" or "skip [number]".
 */
function usage(command: AnyCommand, prefix = "") {
  const options = typedOptions(command.options).map(({ name, required }) =>
    required ? `<${name}>` : `[${name}]`
  );
  return [prefix + command.name, ...options].join(" ");
}

/**
 * The help text of a command or group.
 */
function help(entry: Entry, surface: Surface = "cli"): string {
  if (!isGroup(entry)) {
    const lines = [`${usage(entry)}: ${entry.description}`];
    typedOptions(entry.options).forEach(({ name, description }) =>
      lines.push(`\t${name}: ${description}`)
    );
    return lines.join("\n");
  }

  const lines = [`${entry.name}: ${entry.description}`];
  for (const command of CommandRegistry.subcommands(entry, surface)) {
    lines.push(`\t${usage(command, `${entry.name} `)}: ${command.description}`);
    typedOptions(command.options).forEach(({ name, description }) =>
      lines.push(`\t\t${name}: ${description}`)
    );
  }
  return lines.join("\n");
}

/**
 * Read the option values from the words typed after the command.
 * The options are taken in order, and the last one, if it is a string,
 * takes all the words left so keywords do not need quotes.
 * @returns The values, or the reason they are invalid.
 */
function readOptions(
  declared: OptionSpec[] = [],
  args: string[]
): OptionValues | string {
  const specs = typedOptions(declared);
  const values: OptionValues = {};

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const type = spec.type ?? "string";
    const isLast = i === specs.length - 1;
    const raw =
      isLast && type === "string" && args.length > i
        ? args.slice(i).join(" ")
        : args[i];

    if (raw === undefined) {
      if (spec.required) return `Missing the option <${spec.name}>`;
      continue;
    }

    switch (type) {
      case "number":
      case "integer": {
        const value = Number(raw);
        if (Number.isNaN(value) || (type === "integer" && !Number.isInteger(value)))
          return `The option <${spec.name}> must be ${
            type === "integer" ? "an integer" : "a number"
          }`;
        values[spec.name] = value;
        break;
      }
      case "boolean": {
        const value = ["true", "yes", "1"].includes(raw.toLowerCase())
          ? true
          : ["false", "no", "0"].includes(raw.toLowerCase())
          ? false
          : undefined;
        if (value === undefined)
          return `The option <${spec.name}> must be true or false`;
        values[spec.name] = value;
        break;
      }
      case "user":
        // Take a mention like <@123> or the id itself
        values[spec.name] = raw.replace(/^<@!?(\d+)>$/, "$1");
        break;
      default:
        values[spec.name] = raw;
    }
  }
  return values;
}

/**
 * Turn a result into console text, showing the user mentions by name.
 */
function render(result: Result): string {
  const text =
    typeof result === "string"
      ? result
      : [
          result.title ? `${result.title}: ${result.description}` : result.description,
          ...(result.url ? [`\t${result.url}`] : []),
          ...(result.fields ?? []).map(({ name, value }) => `\t${name}: ${value}`),
          ...componentsText(result),
        ].join("\n");

  return text.replace(/<@!?(\d+)>/g, (_mention, id) => {
    const user = CliContext.client?.users.cache.get(id);
    return user ? `@${user.username}` : `@${id}`;
  });
}

/**
 * Run a command line as the bot owner, from the console or the web panel.
 * Only the commands of the surface can run: the web panel cannot run
 * the commands kept for the console, like "exit" or "world delete".
 * @param guildId The guild the guild commands act on.
 * @param extra Option values given as they are, after the words of the line.
 * @returns The result of the command, or the reason it cannot run.
 */
async function runLine(
  line: string,
  surface: Exclude<Surface, "discord">,
  guildId?: string,
  extra: string[] = []
): Promise<Result> {
  const [name, ...rest] = tokenize(line);
  if (!name) return "";
  let args = rest.concat(extra);

  const entry = CommandRegistry.get(name, surface);
  if (!entry) return `Unknown command "${name}"`;

  let command: AnyCommand;
  if (isGroup(entry)) {
    const found = CommandRegistry.match(entry, surface, args);
    if (!found) return help(entry, surface);
    command = found.command;
    args = found.args;
  } else {
    command = entry;
  }

  const specs = typedOptions(command.options);
  const last = specs.length - 1;
  const typed = args.length - extra.length;
  if (specs[last]?.raw && extra.length === 0 && typed > last) {
    args = [...args.slice(0, last), textAfter(line, 1 + rest.length - typed + last)];
  }

  if (command.guild && !guildId) {
    return surface === "cli"
      ? 'Choose a server first with "guild use <number|name|id>", see "guild list"'
      : "Choose a server first";
  }

  const options = readOptions(command.options, args);
  if (typeof options === "string") {
    const prefix = isGroup(entry) ? `${entry.name} ` : "";
    return `${options}\nUsage: ${usage(command, prefix)}`;
  }

  const context: Context = {
    source: surface,
    client: CliContext.client!,
    options,
    guildId,
  };

  const run = command as AnyCommand & {
    before?: (context: Context) => Promise<Result | void>;
    run: (context: Context) => Promise<Result> | Result;
  };
  return (await run.before?.(context)) ?? (await run.run(context));
}

/**
 * Run a console line as a command, on the guild chosen in the console.
 * @returns The text to show.
 */
async function runCliCommand(line: string): Promise<string> {
  const result = await runLine(line, "cli", CliContext.guild?.id);
  if (typeof result === "string" && result.startsWith("Unknown command"))
    return `${result}, type "help" for the list`;
  return render(result);
}

/**
 * Find the Tab completions of a console line: the command names,
 * the subcommand names, then the values suggested by the options.
 * @returns The completions and the part of the line they complete.
 */
async function completeCli(line: string): Promise<[string[], string]> {
  const words = line.trimStart().split(/\s+/);
  const typed = words.pop() ?? "";
  const match = (names: string[]) =>
    names.filter((name) => name.toLowerCase().startsWith(typed.toLowerCase()));

  if (words.length === 0) {
    return [match(CommandRegistry.list("cli").map(({ name }) => name)), typed];
  }

  const entry = CommandRegistry.get(words[0], "cli");
  if (!entry) return [[], typed];

  let command: AnyCommand | undefined;
  let args: string[];
  if (isGroup(entry)) {
    const found = CommandRegistry.match(entry, "cli", words.slice(1));
    if (!found) {
      // The next word of the names starting with the words typed
      const before = words.slice(1);
      const next = CommandRegistry.subcommands(entry, "cli")
        .map(({ name }) => name.split(" "))
        .filter((parts) => before.every((word, i) => parts[i] === word))
        .map((parts) => parts[before.length]);
      return [match([...new Set(next)]), typed];
    }
    command = found.command;
    args = found.args;
  } else {
    command = entry;
    args = words.slice(1);
  }

  const options = typedOptions(command?.options);
  // The last string option takes all the words left
  const spec = options[Math.min(args.length, options.length - 1)];
  if (!spec?.autocomplete) return [[], typed];

  const choices = await spec.autocomplete({
    source: "cli",
    client: CliContext.client,
    guildId: CliContext.guild?.id,
    typed,
    given: Object.fromEntries(args.slice(0, options.length).map((value, i) => [options[i].name, value])),
  });
  const values = choices.map(({ value }) =>
    /\s/.test(value) ? `"${value}"` : value
  );
  return [match(values), typed];
}

export {
  CliContext,
  runLine,
  runCliCommand,
  completeCli,
  help,
  usage,
  tokenize,
  readOptions,
};
