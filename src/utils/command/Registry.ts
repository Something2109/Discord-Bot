import fs from "node:fs";
import path from "node:path";
import {
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
  SlashCommandSubcommandBuilder,
} from "discord.js";
import { config } from "../Config";
import { Logger } from "../Logger";
import { CommandRules } from "./Rules";
import {
  AnyCommand,
  Group,
  Permission,
  GroupInfo,
  OptionSpec,
  Surface,
  isGroup,
  supports,
} from "./Command";

type Entry = AnyCommand | Group;

/**
 * Loads the commands from the command folders.
 * Each file is a command, each folder a group of subcommands.
 * Files starting with "_" are not commands: "_group" gives the
 * information of its folder, the others hold shared code.
 */
class CommandRegistry {
  private static entries?: Map<string, Entry>;
  /** False if a folder or a command could not be loaded. */
  private static complete = true;
  private static readonly logger = new Logger("CML");
  private static readonly folders = new Set([path.join(__dirname, "default")]);

  /**
   * Add a folder to load the commands from.
   */
  static use(folder: string) {
    this.folders.add(folder);
  }

  /**
   * Load the commands again from the folders.
   */
  static initiate() {
    this.logger.log("Loading commands");

    const entries = new Map<string, Entry>();
    this.complete = true;
    this.folders.forEach((folder) => {
      if (fs.existsSync(folder)) this.load(folder, entries);
      else {
        this.complete = false;
        this.logger.warn(`The command folder ${folder} does not exist`);
      }
    });
    this.entries = entries;
  }

  private static get all() {
    if (!this.entries) this.initiate();
    return this.entries!;
  }

  /**
   * Get a command or group by name, if it can be run from the surface.
   */
  static get(name: string, surface: Surface): Entry | undefined {
    const entry = this.all.get(name);
    return entry && this.available(entry, surface) ? entry : undefined;
  }

  /**
   * The commands and groups that can be run from the surface.
   */
  static list(surface: Surface): Entry[] {
    return [...this.all.values()].filter((entry) =>
      this.available(entry, surface)
    );
  }

  /**
   * The codes of the Discord commands, the rules of the guilds are set for:
   * "*", "music.*", "music.skip"...
   */
  static codes(): string[] {
    const codes = ["*"];
    for (const entry of this.list("discord")) {
      if (!isGroup(entry)) codes.push(entry.name);
      else {
        codes.push(`${entry.name}.*`);
        for (const command of this.subcommands(entry, "discord")) {
          codes.push(`${entry.name}.${command.name}`);
        }
      }
    }
    return codes;
  }

  /** True if every folder and command was loaded. */
  static get loadedAll() {
    if (!this.entries) this.initiate();
    return this.complete;
  }

  /**
   * The subcommands of a group that can be run from the surface.
   */
  static subcommands(group: Group, surface: Surface) {
    return group.commands.filter((command) => supports(command, surface));
  }

  private static available(entry: Entry, surface: Surface) {
    return isGroup(entry)
      ? this.subcommands(entry, surface).length > 0
      : supports(entry, surface);
  }

  /**
   * Send the slash commands to a guild, replacing the old ones.
   */
  static async updateCommands(guildId: string) {
    try {
      // The commands the guild turned off are not shown
      const body = this.list("discord")
        .map((entry) => this.slashCommand(entry, guildId)?.toJSON())
        .filter((command) => command !== undefined);

      const rest = new REST().setToken(String(config.get("token")));
      await rest.put(Routes.applicationGuildCommands(config.applicationId, guildId), {
        body,
      });

      this.logger.log(`Reloaded the slash commands of the guild ${guildId}`);
    } catch (error) {
      this.logger.error(error, `Cannot reload the commands of ${guildId}`);
    }
  }

  /**
   * The permission Discord asks before showing the command. Discord sets it
   * for a whole command, so a group gets one only if all its subcommands
   * share it; the others are checked when they run.
   */
  private static defaultPermission(entry: Entry): Permission | undefined {
    const commands = isGroup(entry)
      ? this.subcommands(entry, "discord")
      : [entry];
    const first = commands[0]?.permission;
    return commands.every((command) => command.permission === first)
      ? first
      : undefined;
  }

  private static slashCommand(entry: Entry, guildId?: string) {
    const enabled = (code: string) => CommandRules.find(guildId, code).enabled;
    const commands = isGroup(entry)
      ? this.subcommands(entry, "discord").filter((command) => enabled(`${entry.name}.${command.name}`))
      : [];
    if (isGroup(entry) ? commands.length === 0 : !enabled(entry.name)) return undefined;

    const builder = new SlashCommandBuilder()
      .setName(entry.name)
      .setDescription(entry.description);

    // Discord would hide it from the roles the guild allows
    const codes = isGroup(entry) ? commands.map((command) => `${entry.name}.${command.name}`) : [entry.name];
    const limited = codes.some((code) => CommandRules.find(guildId, code).roles);
    const permission = this.defaultPermission(entry);
    if (permission && !limited) {
      builder.setDefaultMemberPermissions(PermissionFlagsBits[permission]);
    }

    if (!isGroup(entry)) {
      this.addOptions(builder, entry.options);
      return builder;
    }

    for (const command of commands) {
      const sub = new SlashCommandSubcommandBuilder()
        .setName(command.name)
        .setDescription(command.description);
      this.addOptions(sub, command.options);
      builder.addSubcommand(sub);
    }
    return builder;
  }

  private static addOptions(
    builder: SlashCommandBuilder | SlashCommandSubcommandBuilder,
    options: OptionSpec[] = []
  ) {
    for (const spec of options) {
      const base = <
        T extends {
          setName(n: string): T;
          setDescription(d: string): T;
          setRequired(r: boolean): T;
        }
      >(
        option: T
      ) =>
        option
          .setName(spec.name)
          .setDescription(spec.description)
          .setRequired(spec.required ?? false);

      switch (spec.type ?? "string") {
        case "string":
          builder.addStringOption((option) =>
            base(option).setAutocomplete(spec.autocomplete !== undefined)
          );
          break;
        case "number":
          builder.addNumberOption(base);
          break;
        case "integer":
          builder.addIntegerOption(base);
          break;
        case "boolean":
          builder.addBooleanOption(base);
          break;
        case "user":
          builder.addUserOption(base);
          break;
      }
    }
  }

  private static load(folder: string, entries: Map<string, Entry>) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const entryPath = path.join(folder, entry.name);

      if (entry.isDirectory()) {
        const group = this.loadGroup(entry.name, entryPath);
        if (group) entries.set(group.name, group);
      } else if (this.isCommandFile(entry.name)) {
        const command = this.loadCommand(entryPath);
        if (command) entries.set(command.name, command);
      }
    }
  }

  private static loadGroup(name: string, folder: string): Group | undefined {
    const infoFile = path.join(folder, "_group.js");
    const info: GroupInfo | undefined = fs.existsSync(infoFile)
      ? require(infoFile).default
      : undefined;

    const commands = fs
      .readdirSync(folder)
      .filter((file) => this.isCommandFile(file))
      .map((file) => this.loadCommand(path.join(folder, file)))
      .filter((command): command is AnyCommand => command !== undefined);

    if (commands.length === 0) return undefined;

    return { name, description: name, ...info, commands };
  }

  private static isCommandFile(file: string) {
    return (
      file.endsWith(".js") && !file.endsWith(".test.js") && !file.startsWith("_")
    );
  }

  private static loadCommand(file: string): AnyCommand | undefined {
    const command = require(file).default;

    if (!command?.name || typeof command.run !== "function") {
      this.complete = false;
      this.logger.warn(`No command exported by default in ${file}`);
      return undefined;
    }
    this.logger.log(`Loaded the command ${command.name} from ${file}`);
    return command;
  }
}

export { CommandRegistry, Entry };
