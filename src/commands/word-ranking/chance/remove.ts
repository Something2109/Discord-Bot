import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, readTarget, showTarget, targetOptions } from "../_group";
import { chanceList } from "./_group";

export default defineCommand<{ word?: string; user?: string }>({
  name: "remove",
  description: "Remove the chance of a word, a user or both, back to the one of the server",
  options: targetOptions,
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const chances = chanceList(context);
    if (!chances) return noGuildData;

    const target = readTarget(context);
    if (typeof target === "string") return target;
    if (!target.word && !target.userId) {
      return "Give a word, a user or both. The chance of the server is changed with set.";
    }

    const who = showTarget(target);
    return chances.remove(target)
      ? `Removed the chance of ${who}, the one of the server applies.`
      : `There is no chance of ${who}.`;
  },
});
