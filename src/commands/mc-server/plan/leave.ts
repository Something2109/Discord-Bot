import { defineCommand } from "../../../utils/command/Command";
import { checkPlan, numberOption, planReply, plans } from "./_group";

export default defineCommand<{ number: number }>({
  name: "leave",
  description: "Say you will not play after all",
  options: [numberOption],
  guild: true,
  surfaces: ["discord"],
  before: async (context) => checkPlan(context),
  run(context) {
    plans().leave(context.options.number, context.interaction!.user.id);
    return planReply(context);
  },
});
