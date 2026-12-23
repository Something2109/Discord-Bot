import { usage } from "./Cli";
import { AnyCommand, Group, OptionSpec, Reply, Surface, defineCommand, isGroup } from "./Command";
import { CommandRegistry } from "./Registry";

/** The languages of the help of the groups. */
const LANGUAGES = { vi: "Tiếng Việt", en: "English" } as const;

type Language = keyof typeof LANGUAGES;

type Texts = { [language in Language]: string };

/** The explanation of a group: how it works, then each of its topics. */
type GroupHelp = {
  overview: Texts;
  topics?: {
    [topic: string]: {
      summary: Texts;
      details: Texts;
      /** The commands of the topic, or their first word: the topic itself by default. */
      commands?: string[];
    };
  };
};

const languageOption: OptionSpec = {
  name: "language",
  description: "vi or en, vi if empty",
  autocomplete: ({ typed }) =>
    Object.entries(LANGUAGES)
      .filter(([value, name]) => `${value} ${name}`.toLowerCase().includes(typed.toLowerCase()))
      .map(([value, name]) => ({ name, value })),
};

/** @returns The language typed, Vietnamese if empty, or why it is not one. */
function readLanguage(typed?: string): Language | string {
  const value = typed?.trim().toLowerCase() || "vi";
  return value in LANGUAGES ? (value as Language) : "The language must be vi or en.";
}

const isLanguage = (value: string): value is Language => value in LANGUAGES;

const WORDS = {
  vi: {
    how: "cách hoạt động",
    commands: "Lệnh",
    topics: (group: string) => `**Chủ đề**: chạy \`/${group} help topic:<chủ đề>\` để xem kỹ từng phần.`,
    unknown: (topic: string, names: string) => `Không có chủ đề ${topic}. Các chủ đề: ${names}.`,
  },
  en: {
    how: "how it works",
    commands: "Commands",
    topics: (group: string) => `**Topics**: run \`/${group} help topic:<topic>\` to see each part in detail.`,
    unknown: (topic: string, names: string) => `There is no topic ${topic}. The topics: ${names}.`,
  },
};

/** True if the command is one of the names, or in a subgroup of one of them. */
const among = (command: AnyCommand, names: string[]) =>
  names.some((name) => command.name === name || command.name.startsWith(`${name} `));

/** The subcommands of a group, but its help, read from the code so they never drift from it. */
function commandsOf(name: string, surface: Surface): AnyCommand[] {
  const group = CommandRegistry.get(name, surface);
  if (!group || !isGroup(group)) return [];
  return CommandRegistry.subcommands(group, surface).filter((command) => command.name !== "help");
}

function showCommands(group: string, commands: AnyCommand[], language: Language) {
  if (commands.length === 0) return [];
  const lines = commands.map((command) => {
    const line = `\`/${usage(command, `${group} `)}\``;
    // The descriptions of the code are in English
    return language === "en" ? `${line}: ${command.description}` : line;
  });
  return ["", `**${WORDS[language].commands}**`, ...lines];
}

/**
 * The help command of a group: how it works, then with `topic` each part in detail,
 * in Vietnamese or English.
 * @param group The name of the group, like "music".
 */
function defineHelp(group: string, help: GroupHelp) {
  const topics = help.topics ?? {};
  const names = Object.keys(topics);
  const topicOption: OptionSpec = {
    name: "topic",
    description: "A part of the commands, how it all works if empty",
    autocomplete: ({ typed }) =>
      Object.entries(topics)
        .filter(([topic]) => topic.includes(typed.toLowerCase()))
        .map(([topic, { summary }]) => ({ name: `${topic}: ${summary.en}`, value: topic })),
  };

  return defineCommand<{ topic?: string; language?: string }>({
    name: "help",
    description: `Explain how the ${group} commands work, in Vietnamese or English`,
    options: names.length > 0 ? [topicOption, languageOption] : [languageOption],
    run({ options, source }): Reply | string {
      const language = readLanguage(options.language);
      if (!isLanguage(language)) return language;
      const words = WORDS[language];
      const title = (CommandRegistry.get(group, source) as Group | undefined)?.title ?? group;
      const commands = commandsOf(group, source);
      const topic = options.topic?.trim().toLowerCase();

      if (!topic) {
        // Without topics, the one page shows every command
        const rest =
          names.length > 0
            ? ["", words.topics(group), ...names.map((name) => `- \`${name}\`: ${topics[name].summary[language]}`)]
            : showCommands(group, commands, language);
        return { title: `${title}: ${words.how}`, description: [help.overview[language], ...rest].join("\n") };
      }

      const entry = topics[topic];
      if (!entry) return words.unknown(topic, names.join(", ") || "-");
      const own = commands.filter((command) => among(command, entry.commands ?? [topic]));
      return {
        title: `${title}: ${topic}`,
        description: [entry.details[language], ...showCommands(group, own, language)].join("\n").slice(0, 4000),
      };
    },
  });
}

export { defineHelp, languageOption, readLanguage, isLanguage, among, commandsOf, GroupHelp, Language, LANGUAGES };
