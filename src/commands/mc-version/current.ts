import { defineCommand } from "../../utils/command/Command";
import { javaVersion } from "../../utils/mc-server/Java";
import { pickWorld, server, worldOption } from "./_group";

export default defineCommand<{ world?: string }>({
  name: "current",
  description: "Show the version of a Minecraft world",
  options: [worldOption],
  async run(context) {
    const { jar } = server;
    let title = "The version of the Minecraft server";
    let version: string | undefined;
    let versionText: string;
    if (jar.isCustom) {
      // The world does not matter: every world runs the jar of the owner
      versionText = `Your own jar: ${jar.customJar}`;
    } else {
      const world = pickWorld(context, context.options.world);
      if (typeof world === "string") return world;
      title = `The version of ${world.name}`;
      version = world.version;
      versionText = version ?? "Not set yet, the latest release from its first start";
    }

    let latest: string;
    try {
      const release = (await jar.latest()).release;
      latest = release === version ? `${release}, up to date` : release;
    } catch (error) {
      latest = `Cannot ask Mojang: ${(error as Error).message}`;
    }

    const java = await javaVersion(server.java);
    const needed = version ? jar.info(version)?.java : undefined;
    const javaText =
      java === undefined
        ? `Cannot run "${server.java}"`
        : needed && java < needed
        ? `Java ${java}, but ${version} needs Java ${needed}`
        : `Java ${java}${needed ? `, ${version} needs Java ${needed}` : ""}`;

    return {
      description: title,
      fields: [
        { name: "Version", value: versionText },
        { name: "Latest release", value: latest },
        { name: "Java", value: javaText },
      ],
    };
  },
});
