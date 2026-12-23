import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, readTarget, showTarget, targetOptions } from "../_group";
import { chanceList } from "./_group";

export default defineCommand<{ percent: number; word?: string; user?: string }>({
  name: "set",
  description: "Set the chance of a reply of the server, or of a word, a user or both",
  options: [
    { name: "percent", description: "0 to 100, 100 for every time", type: "integer", required: true },
    ...targetOptions,
  ],
  guild: true,
  permission: "ManageGuild",
  run(context) {
    const chances = chanceList(context);
    if (!chances) return noGuildData;

    const { percent } = context.options;
    if (percent < 0 || percent > 100) return "Give 0 to 100 percent, 100 to answer every time.";
    const target = readTarget(context);
    if (typeof target === "string") return target;

    chances.set(percent, target);
    return `The chance of ${showTarget(target)} is now ${percent}%, still counted every time.`;
  },
});
