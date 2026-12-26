import { time, TimestampStyles, userMention } from "discord.js";
import { GuildContext, OptionSpec, Reply, defineGroup } from "../../../utils/command/Command";
import { Database } from "../../../utils/database/Database";
import type { GamePlan } from "../../../utils/database/GamePlans";
import { worlds } from "../_group";

export default defineGroup({ description: "Choose a time to play together, when the server starts by itself" });

type PlanContext = GuildContext<{ number: number }>;

export const plans = () => Database.gamePlans;

/** The plan of the number given, if it is one of this server still to come. */
export const planOf = ({ guildId, options }: PlanContext) => plans().get(guildId, options.number);

/** Refuses a plan already over, telling only who asked. */
export const checkPlan = (context: PlanContext) =>
  planOf(context) ? undefined : `There is no plan ${context.options.number}, it may be over or cancelled`;

/** When a plan is, in the time zone of each reader on Discord. */
export function whenOf(plan: GamePlan, source: GuildContext["source"]) {
  const at = new Date(plan.time);
  if (source !== "discord") return at.toLocaleString();
  return `${time(at, TimestampStyles.LongDateTime)} (${time(at, TimestampStyles.RelativeTime)})`;
}

/** The numbers of the plans of this server. */
export const numberOption: OptionSpec = {
  name: "number",
  description: "The number of the plan",
  type: "integer",
  required: true,
  autocomplete: ({ guildId, typed }) =>
    (guildId ? plans().list(guildId) : [])
      .map((plan) => ({ name: `${plan.id}. ${new Date(plan.time).toLocaleString()}`, value: String(plan.id) }))
      .filter(({ name }) => name.includes(typed)),
};

const SHOWN = 40;

export function playersOf({ players }: GamePlan) {
  const more = players.length > SHOWN ? ` and ${players.length - SHOWN} more` : "";
  return players.slice(0, SHOWN).map((id) => userMention(id)).join(" ") + more || "Nobody yet";
}

export const worldOf = ({ world }: GamePlan) => (world ? worlds.get(world)?.name ?? world : "The last one played");

/** A plan with the buttons to say who comes. */
export function planReply({ guildId, options, source }: PlanContext): Reply | string {
  const plan = plans().get(guildId, options.number);
  if (!plan) return `There is no plan ${options.number}, it may be over or cancelled`;
  return {
    description: `Playing Minecraft ${whenOf(plan, source)}`,
    fields: [
      { name: "World", value: worldOf(plan) },
      { name: `Players (${plan.players.length})`, value: playersOf(plan) },
    ],
    buttons: [
      { label: "✅ I'm in", command: `mc-server plan join ${plan.id}`, style: "success" },
      { label: "Can't come", command: `mc-server plan leave ${plan.id}` },
      { label: "Cancel", command: `mc-server plan cancel ${plan.id}`, style: "danger" },
    ],
  };
}
