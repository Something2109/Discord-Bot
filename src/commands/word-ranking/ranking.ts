import { defineCommand } from "../../utils/command/Command";
import { PERIODS, periodOption, readPeriod } from "../../utils/words/period";
import { noGuildData, rankingReply, wordList } from "./_group";

export default defineCommand<{ user?: string; word?: string; period?: string }>({
  name: "ranking",
  description: "Show the local ranking of saying banned words",
  options: [
    { name: "user", description: "The user to search", type: "user" },
    { name: "word", description: "The word to search" },
    periodOption,
  ],
  guild: true,
  run(context) {
    const list = wordList(context);
    if (!list) return noGuildData;

    const { word, user } = context.options;
    const period = readPeriod(context.options.period);
    if (!period) return "The period must be all, week or month.";

    const ranking = list.ranking(word, user, period);
    if (period === "all") return rankingReply("Ranking", ranking);
    const reply = rankingReply(`Ranking of ${PERIODS[period]}`, ranking);
    return ranking.length > 0 ? reply : { ...reply, description: `Nobody said a tracked word ${PERIODS[period]}` };
  },
});
