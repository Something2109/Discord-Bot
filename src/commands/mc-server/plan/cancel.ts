import { PermissionFlagsBits } from "discord.js";
import { defineCommand } from "../../../utils/command/Command";
import { checkPlan, numberOption, planOf, plans, whenOf } from "./_group";

export default defineCommand<{ number: number }>({
  name: "cancel",
  description: "Cancel a plan, yours or with Manage Server",
  options: [numberOption],
  guild: true,
  async before(context) {
    const refused = checkPlan(context);
    if (refused) return refused;
    const { interaction } = context;
    if (!interaction || interaction.user.id === planOf(context)!.authorId) return;
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      return "Only who made the plan or Manage Server can cancel it";
    }
  },
  run(context) {
    const plan = planOf(context);
    if (!plan) return checkPlan(context)!;
    plans().remove(plan.id);
    return `Cancelled the plan of ${whenOf(plan, context.source)}`;
  },
});
