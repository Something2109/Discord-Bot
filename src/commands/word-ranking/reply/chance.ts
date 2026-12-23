import { defineCommand } from "../../../utils/command/Command";
import { DEFAULT_CHANCE } from "../../../utils/database/WordRules";
import { noGuildData, suggestWords, wordList, wordRules } from "../_group";

const showChance = (percent: number) => (percent >= 100 ? "every time" : `${percent}% of the times`);

export default defineCommand<{ word?: string; percent?: number }>({
  name: "chance",
  description: "Answer a word only some of the times it is said, still counting it every time",
  options: [
    { name: "word", description: "The tracked word, empty to see all", autocomplete: suggestWords },
    { name: "percent", description: "0 to 100, empty to see it, 100 for every time", type: "integer" },
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const rules = wordRules(context);
    const words = wordList(context);
    if (!rules || !words) return noGuildData;

    const { percent } = context.options;
    const word = context.options.word?.trim();
    if (!word) {
      if (percent !== undefined) return "Give the word to set the chance of.";
      const chances = rules.chances();
      if (chances.length === 0) return `Every word is answered ${showChance(DEFAULT_CHANCE)}.`;
      const lines = chances.map((item) => `${item.word}: ${item.percent}%`);
      return {
        title: "Chance of a reply",
        description: [...lines, `The other words: ${DEFAULT_CHANCE}%`].join("\n").slice(0, 4000),
      };
    }

    const saved = words.find(word);
    if (saved === undefined) return `The word ${word} is not tracked.`;
    if (percent === undefined) return `${saved} is answered ${showChance(rules.chanceOf([saved]))}.`;
    if (percent < 0 || percent > 100) return "Give 0 to 100 percent, 100 to answer every time.";

    rules.setChance(saved, percent);
    return percent >= 100
      ? `${saved} is now answered every time.`
      : `${saved} is now answered ${showChance(percent)}, and still counted every time.`;
  },
});
