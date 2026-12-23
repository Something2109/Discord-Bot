import { defineCommand } from "../../utils/command/Command";
import type { Period } from "../../utils/web/types";
import { PERIODS } from "../../utils/words/period";
import { noGuildData, rankingReply, wordList } from "./_group";

const isPeriod = (value: string): value is Period => Object.keys(PERIODS).includes(value);

export default defineCommand<{ user?: string; word?: string; period?: string }>({
  name: "ranking",
  description: "Show the local ranking of saying banned words",
  options: [
    { name: "user", description: "The user to search", type: "user" },
    { name: "word", description: "The word to search" },
    {
      name: "period",
      description: "all, week (from Monday) or month, all if empty",
      autocomplete: ({ typed }) =>
        Object.entries(PERIODS)
          .filter(([value, name]) => `${value} ${name}`.includes(typed.toLowerCase()))
          .map(([value, name]) => ({ name, value })),
    },
  ],
  guild: true,
  run(context) {
    const list = wordList(context);
    if (!list) return noGuildData;

    const { word, user } = context.options;
    const period = context.options.period?.trim().toLowerCase() || "all";
    if (!isPeriod(period)) return "The period must be all, week or month.";

    const ranking = list.ranking(word, user, period);
    if (period === "all") return rankingReply("Ranking", ranking);
    const reply = rankingReply(`Ranking of ${PERIODS[period]}`, ranking);
    return ranking.length > 0 ? reply : { ...reply, description: `Nobody said a tracked word ${PERIODS[period]}` };
  },
});
