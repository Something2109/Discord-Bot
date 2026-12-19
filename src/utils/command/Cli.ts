import { Client, Guild } from "discord.js";
import ConsoleLineInterface from "../logging/Console";
import {
  AnyCommand,
  Context,
  OptionSpec,
  OptionValues,
  Result,
  isGroup,
} from "./Command";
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
  const tokens: string[] = [];
  for (const match of line.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

/**
 * The usage line of a command, like "add <url>" or "skip [number]".
 */
function usage(command: AnyCommand, prefix = "") {
  const options = (command.options ?? []).map(({ name, required }) =>
    required ? `<${name}>` : `[${name}]`
  );
  return [prefix + command.name, ...options].join(" ");
}

/**
 * The help text of a command or group.
 */
function help(entry: Entry): string {
  if (!isGroup(entry)) {
    const lines = [`${usage(entry)}: ${entry.description}`];
    (entry.options ?? []).forEach(({ name, description }) =>
      lines.push(`\t${name}: ${description}`)
    );
    return lines.join("\n");
  }

  const lines = [`${entry.name}: ${entry.description}`];
  for (const command of CommandRegistry.subcommands(entry, "cli")) {
    lines.push(`\t${usage(command, `${entry.name} `)}: ${command.description}`);
    (command.options ?? []).forEach(({ name, description }) =>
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
  specs: OptionSpec[] = [],
  args: string[],
  guildId?: string
): OptionValues | string {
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
      default: {
        const choices = spec.choices?.(guildId, "cli");
        if (choices?.length) {
          const choice = choices.find(
            ({ name, value }) => value === raw || name === raw
          );
          if (!choice)
            return `The option <${spec.name}> must be one of: ${choices
              .map(({ value }) => value)
              .join(", ")}`;
          values[spec.name] = choice.value;
        } else {
          values[spec.name] = raw;
        }
      }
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
        ].join("\n");

  return text.replace(/<@!?(\d+)>/g, (mention, id) => {
    const user = CliContext.client?.users.cache.get(id);
    return user ? `@${user.username}` : `@${id}`;
  });
}

/**
 * Run a console line as a command.
 * @returns The text to show.
 */
async function runCliCommand(line: string): Promise<string> {
  const [name, ...args] = tokenize(line);
  if (!name) return "";

  const entry = CommandRegistry.get(name, "cli");
  if (!entry) return `Unknown command "${name}", type "help" for the list`;

  let command: AnyCommand;
  if (isGroup(entry)) {
    const subName = args.shift();
    const sub = CommandRegistry.subcommands(entry, "cli").find(
      (command) => command.name === subName
    );
    if (!sub) return help(entry);
    command = sub;
  } else {
    command = entry;
  }

  const guild = CliContext.guild;
  if (command.guild && !guild) {
    return 'Choose a server first with "guild use <number|name|id>", see "guild list"';
  }

  const options = readOptions(command.options, args, guild?.id);
  if (typeof options === "string") {
    const prefix = isGroup(entry) ? `${entry.name} ` : "";
    return `${options}\nUsage: ${usage(command, prefix)}`;
  }

  const context: Context = {
    source: "cli",
    client: CliContext.client!,
    options,
    guildId: guild?.id,
  };

  const run = command as AnyCommand & {
    before?: (context: Context) => Promise<Result | void>;
    run: (context: Context) => Promise<Result> | Result;
  };
  const result = (await run.before?.(context)) ?? (await run.run(context));
  return render(result);
}

export { CliContext, runCliCommand, help, tokenize };
