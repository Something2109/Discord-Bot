import { defineCommand } from "../../../utils/command/Command";
import { MAX_PLAYERS } from "../../../utils/database/GamePlans";
import { checkPlan, numberOption, planOf, planReply, plans } from "./_group";

export default defineCommand<{ number: number }>({
  name: "join",
  description: "Say you will play, to be called when it is time",
  options: [numberOption],
  guild: true,
  surfaces: ["discord"],
  async before(context) {
    const refused = checkPlan(context);
    if (refused) return refused;
    if (!plans().join(planOf(context)!.id, context.interaction!.user.id)) {
      return `This plan already has ${MAX_PLAYERS} players`;
    }
  },
  run: planReply,
});
