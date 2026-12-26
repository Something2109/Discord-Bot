import type { GamePlan, GamePlans } from "../database/GamePlans";
import { Logger } from "../Logger";

/** How late a plan still starts, like when the bot was restarting, in milliseconds. */
const MAX_LATE = 30 * 60 * 1000;

type RunnerOptions = {
  plans: () => GamePlans;
  /** Start the server for the plan. @returns What happened, for the players. */
  start: (plan: GamePlan) => Promise<string>;
  /** Send a message to a channel, pinging the users. */
  send: (channelId: string, users: string[], description: string) => Promise<unknown>;
};

/**
 * Starts the server and calls the players when it is time to play.
 */
class PlanRunner {
  private readonly logger = new Logger("PLN");

  constructor(private readonly options: RunnerOptions) {}

  /** Called many times a minute. */
  async tick(now = Date.now()) {
    try {
      const plans = this.options.plans();
      for (const plan of plans.due(now)) {
        // Removed first, so whatever fails, nobody is called again and again
        plans.remove(plan.id);
        await this.run(plan, now);
      }
    } catch (error) {
      this.logger.error(error, "Cannot run the plans");
    }
  }

  private async run(plan: GamePlan, now: number) {
    const { start, send } = this.options;
    // Everyone who said they would play changed their mind
    if (plan.players.length === 0) return;
    let result: string;
    try {
      result =
        now - plan.time > MAX_LATE
          ? "The bot was off when it was time to play, so the server was not started"
          : await start(plan);
    } catch (error) {
      this.logger.error(error, "Cannot start the server for a plan");
      result = "The server could not be started, see the log of the bot";
    }
    try {
      await send(plan.channelId, plan.players, result);
    } catch (error) {
      this.logger.error(error, `Cannot call the players in the channel ${plan.channelId}`);
    }
  }
}

export { MAX_LATE, PlanRunner };
