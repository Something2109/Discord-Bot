import { usage } from "../../utils/command/Cli";
import { defineCommand, isGroup } from "../../utils/command/Command";
import { CommandRegistry } from "../../utils/command/Registry";
import { Language, languageOption, readLanguage } from "./_group";
import { HELP_OVERVIEW, HELP_TOPICS } from "./_helpTexts";

const TITLES = {
  vi: { overview: "Word ranking: cách hoạt động", topic: "Word ranking", commands: "Lệnh" },
  en: { overview: "Word ranking: how it works", topic: "Word ranking", commands: "Commands" },
};

/** The commands of a topic, read from the code so they never drift from it. */
function commandsOf(topic: string, language: Language) {
  const group = CommandRegistry.get("word-ranking", "discord");
  if (!group || !isGroup(group)) return [];
  return CommandRegistry.subcommands(group, "discord")
    .filter(({ name }) => name === topic || name.startsWith(`${topic} `))
    .map((command) => {
      const line = `\`/${usage(command, "word-ranking ")}\``;
      // The descriptions of the code are in English
      return language === "en" ? `${line}: ${command.description}` : line;
    });
}

export default defineCommand<{ topic?: string; language?: string }>({
  name: "help",
  description: "Explain how the words are counted and answered, and each group of commands",
  options: [
    {
      name: "topic",
      description: "A group of commands, how it all works if empty",
      autocomplete: ({ typed }) =>
        Object.entries(HELP_TOPICS)
          .filter(([topic]) => topic.includes(typed.toLowerCase()))
          .map(([topic, { summary }]) => ({ name: `${topic}: ${summary.en}`, value: topic })),
    },
    languageOption,
  ],
  run({ options }) {
    const language = readLanguage(options.language);
    if (!(language in TITLES)) return language;
    const lang = language as Language;
    const titles = TITLES[lang];
    const topic = options.topic?.trim().toLowerCase();

    if (!topic) {
      const topics = Object.entries(HELP_TOPICS).map(([name, { summary }]) => `- \`${name}\`: ${summary[lang]}`);
      return { title: titles.overview, description: [HELP_OVERVIEW[lang], ...topics].join("\n") };
    }

    const entry = HELP_TOPICS[topic];
    if (!entry) {
      const names = Object.keys(HELP_TOPICS).join(", ");
      return lang === "vi"
        ? `Không có chủ đề ${topic}. Các chủ đề: ${names}.`
        : `There is no topic ${topic}. The topics: ${names}.`;
    }
    const commands = commandsOf(topic, lang);
    return {
      title: `${titles.topic}: ${topic}`,
      description: [entry.details[lang], ...(commands.length ? ["", `**${titles.commands}**`, ...commands] : [])]
        .join("\n")
        .slice(0, 4000),
    };
  },
});
