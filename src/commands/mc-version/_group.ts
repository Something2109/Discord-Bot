import {
  AutocompleteQuery,
  Choice,
  defineGroup,
  OptionSpec,
} from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { server, worlds } from "../../utils/mc-server/instance";
import { guildScope, WorldScope } from "../../utils/mc-server/world/guildScope";
import { targetWorld } from "../../utils/mc-server/world/targetWorld";
import { World } from "../../utils/mc-server/world/WorldService";

export default defineGroup({
  description: "See and change the version of the Minecraft worlds",
  title: "Minecraft Version",
});

export { server, worlds };

/** The world option of the commands acting on the version of one world. */
export const worldOption: OptionSpec = {
  name: "world",
  description: "The name or folder of the world, by default the last one started",
  autocomplete: (query) => worlds.suggest(query.typed, guildScope(query)),
};

/**
 * The world named, else the last one started here, else the only one.
 */
export const pickWorld = (context: WorldScope, named?: string) =>
  targetWorld(worlds, Database.lastWorlds, context, named);

/** The version of the world the server runs, if it runs one. */
export function runningVersion() {
  const running = server.runningWorld;
  return running ? worlds.get(running)?.version : undefined;
}

/**
 * The reason the version of the world cannot be changed now, if any.
 */
function cannotInstall(world: World): string | undefined {
  if (world.running) return `Stop the server before changing the version of ${world.name}`;
  if (server.jar.busy) return `The version ${server.jar.busy} is being downloaded`;
  // Writing the version over a broken file would drop what is in it
  const broken = worlds.fileError(world.id);
  if (broken) return `The file of ${world.name} is broken (${broken}), fix it first`;
}

/**
 * Suggest the versions matching the typed text, releases first.
 */
export async function suggestVersions({
  typed,
}: AutocompleteQuery): Promise<Choice[]> {
  const text = typed.trim().toLowerCase();
  const versions = await server.jar.versions(true);
  const matching = versions.filter((version) =>
    version.id.toLowerCase().includes(text)
  );
  const releases = matching.filter((version) => version.type === "release");
  const others = matching.filter((version) => version.type !== "release");

  return [...releases, ...others].map((version) => ({
    name:
      version.type === "release" ? version.id : `${version.id} (${version.type})`,
    value: version.id,
  }));
}

/**
 * Put a world on a version, downloading it if needed, and tell how it went.
 * @param id The version.
 * @param allowOlder Allow going back to an older version.
 */
export async function installVersion(world: World, id: string, allowOlder: boolean): Promise<string> {
  if (server.jar.isCustom) {
    return `MC_DIR points to the jar ${server.jar.customJar}, which the bot does not change`;
  }

  const current = world.version;
  let warning = "";
  if (current && current !== id && (await server.jar.isOlder(id, current))) {
    if (!allowOlder) {
      return (
        `${id} is older than ${current}, the version of ${world.name}. Minecraft cannot load a world saved by a ` +
        "newer version, so going back is only allowed from the bot console"
      );
    }
    warning = `\n${world.name} was saved with ${current} and may not load in ${id}, keep a backup`;
  }

  // Checked after asking Mojang, since the world may have started meanwhile
  const refusal = cannotInstall(worlds.get(world.id) ?? world);
  if (refusal) return refusal;

  try {
    const { from } = await server.jar.ensure(id);
    if (current === id) return `${world.name} is already on Minecraft ${id}`;
    worlds.setVersion(world.id, id);
    return from === "download"
      ? `Downloaded Minecraft ${id}, ${world.name} runs it from its next start${warning}`
      : `${world.name} runs Minecraft ${id} from its next start, already downloaded${warning}`;
  } catch (error) {
    return `Cannot install ${id}: ${(error as Error).message}`;
  }
}
