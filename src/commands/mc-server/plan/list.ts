import { defineCommand } from "../../../utils/command/Command";
import { playersOf, plans, whenOf, worldOf } from "./_group";

export default defineCommand({
  name: "list",
  description: "Show the plans to come",
  guild: true,
  run({ guildId, source }) {
    const list = plans().list(guildId);
    if (list.length === 0) return "There is no plan to play, make one with /mc-server plan new";
    return {
      description: "The plans to come:",
      fields: list.map((plan) => ({
        name: `${plan.id}. ${worldOf(plan)}`,
        value: `${whenOf(plan, source)}\n${playersOf(plan)}`,
      })),
    };
  },
});
