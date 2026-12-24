import type { SqliteLastWorlds } from "../../database/LastWorlds";
import { guildScope, WorldScope } from "./guildScope";
import { World, WorldService } from "./WorldService";

/**
 * The world a command acts on: the named one, else the last one started by the guild
 * (by the bot without a guild), else the only one there is.
 * @returns The world, or what to do to name one.
 */
export function targetWorld(
  worlds: WorldService,
  lastWorlds: Pick<SqliteLastWorlds, "get">,
  context: WorldScope,
  named?: string
): World | string {
  const scope = guildScope(context);
  if (named) return worlds.find(named, scope);

  const available = worlds.list(scope);
  if (available.length === 0) return "There is no world here yet";

  // The last world may have been moved to another guild since
  const last = lastWorlds.get(context.guildId ?? "");
  const world = available.find((item) => item.id === last) ?? (available.length === 1 ? available[0] : undefined);
  return world ?? "Name the world, there is more than one";
}
