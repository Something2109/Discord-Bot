import {
  AutocompleteQuery,
  Choice,
  defineGroup,
} from "../../utils/command/Command";
import { ServerStatus } from "../../utils/mc-server/Server";
import { server } from "../../utils/mc-server/instance";

export default defineGroup({
  description: "See and change the version of the Minecraft server",
  title: "Minecraft Version",
});

export { server };

/**
 * The reason the version cannot be changed now, if any.
 */
export async function cannotInstall(): Promise<string | undefined> {
  if ((await server.status()) !== ServerStatus.Offline) {
    return "Stop the server before changing its version";
  }
  if (server.jar.busy) {
    return `The version ${server.jar.busy} is being downloaded`;
  }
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
 * Install a version and tell how it went.
 * @param id The version to install.
 * @param allowOlder Allow going back to an older version.
 */
export async function installVersion(id: string, allowOlder: boolean) {
  const refusal = await cannotInstall();
  if (refusal) return refusal;

  const current = server.jar.installed?.version;
  let warning = "";
  if (current && current !== id && (await server.jar.isOlder(id, current))) {
    if (!allowOlder) {
      return `${id} is older than the installed ${current}. Minecraft cannot load a world saved by a newer version, so going back is only allowed from the bot console`;
    }
    warning = `\nWorlds saved with ${current} may not load in ${id}, keep a backup`;
  }

  try {
    const { version, from } = await server.jar.install(id);
    switch (from) {
      case "current":
        return `Minecraft ${version} is already installed`;
      case "store":
        return `Switched to Minecraft ${version}, already downloaded${warning}`;
      case "download":
        return `Downloaded and installed Minecraft ${version}${warning}`;
    }
  } catch (error) {
    return `Cannot install ${id}: ${(error as Error).message}`;
  }
}
