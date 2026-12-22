import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, sentenceList, showReply, suggestWords, wordList } from "../_group";

export default defineCommand<{ word?: string }>({
  name: "list",
  description: "Show which messages answer which words",
  options: [{ name: "word", description: "Only this word", autocomplete: suggestWords }],
  guild: true,
  run(context) {
    const words = wordList(context);
    const sentences = sentenceList(context);
    if (!words || !sentences) return noGuildData;

    // The numbers are the ones of reply list
    const all = sentences.all().map((item, i) => ({ ...item, number: i + 1 }));
    const lines = (word: string) =>
      all
        .filter((item) =>
          word ? item.words.includes(word) : item.words.length === 0
        )
        .map((item) => `\t${item.number}. ${showReply(item)}`);
    const general = lines("");
    const fallback = general.length > 0 ? "the messages for any word" : "the default message";

    const typed = context.options.word;
    const only = typed && (words.find(typed) ?? typed);
    const tracked = words
      .wordList()
      .map(({ word }) => word!)
      .filter((word) => !only || word === only);
    if (tracked.length === 0) return "No tracked word to show.";

    const bound = tracked.filter((word) => lines(word).length > 0);
    const unbound = tracked.filter((word) => !bound.includes(word));
    const text = [
      ...bound.flatMap((word) => [`**${word}**`, ...lines(word)]),
      ...(unbound.length > 0 ? [`**${unbound.join(", ")}**: ${fallback}`] : []),
      ...(!only && general.length > 0 ? ["**Any word**", ...general] : []),
    ].join("\n");

    return { title: "Words and their messages", description: text.slice(0, 4000) };
  },
});
