import { config } from "../Config";
import type { GamePlan } from "../database/GamePlans";
import { server, worlds } from "../mc-server/instance";
import { ServerStatus } from "../mc-server/Server";

/**
 * Start the server with the world of a plan, unless it runs already.
 * @returns What happened, for the players.
 */
export async function startPlan({ guildId, world: wanted }: Pick<GamePlan, "guildId" | "world">): Promise<string> {
  if ((await server.status()) !== ServerStatus.Offline) {
    if (!worlds.canUse(guildId, server.world)) {
      return "It is time to play, but the server runs a world of another Discord server";
    }
    const running = worlds.get(server.world)?.name ?? server.world;
    return !wanted || wanted === server.world
      ? `It is time to play! The server already runs ${running}${address()}`
      : `It is time to play, but the server runs another world, ${running}${address()}`;
  }

  const world = wanted ? worlds.find(wanted, guildId) : worlds.choose(server.world, guildId);
  if (typeof world === "string") return `It is time to play, but the server cannot start: ${world}`;
  server.world = world.id;
  return (await server.start()) === ServerStatus.Offline
    ? `It is time to play, but the server failed to start with ${world.name}`
    : `It is time to play! The server is starting with ${world.name}${address()}`;
}

function address() {
  const value = config.get("mc.address");
  return value ? `\nAddress: ${value}` : "";
}
