import { defineCommand } from "../../utils/command/Command";
import { javaVersion } from "../../utils/mc-server/Java";
import { server } from "./_group";

export default defineCommand({
  name: "current",
  description: "Show the installed version of the Minecraft server",
  async run() {
    const installed = server.jar.installed;
    const version = installed
      ? installed.version
      : server.jar.isCustom
      ? `Your own jar: ${server.jar.file}`
      : "None, the latest release is downloaded on the first start";

    let latest: string;
    try {
      const release = (await server.jar.latest()).release;
      latest =
        release === installed?.version ? `${release}, up to date` : release;
    } catch (error) {
      latest = `Cannot ask Mojang: ${(error as Error).message}`;
    }

    const java = await javaVersion(server.java);
    const needed = installed?.java;
    const javaText =
      java === undefined
        ? `Cannot run "${server.java}"`
        : needed && java < needed
        ? `Java ${java}, but ${installed?.version} needs Java ${needed}`
        : `Java ${java}${needed ? `, ${installed?.version} needs Java ${needed}` : ""}`;

    return {
      description: "The version of the Minecraft server",
      fields: [
        { name: "Installed", value: version },
        { name: "Latest release", value: latest },
        { name: "Java", value: javaText },
      ],
    };
  },
});
