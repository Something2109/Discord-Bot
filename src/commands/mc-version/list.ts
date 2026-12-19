import { defineCommand } from "../../utils/command/Command";
import { server } from "./_group";

export default defineCommand<{ snapshots?: boolean }>({
  name: "list",
  description: "List the newest versions of the Minecraft server",
  options: [
    {
      name: "snapshots",
      description: "Also list the snapshots and pre-releases",
      type: "boolean",
    },
  ],
  async run({ options }) {
    const versions = (await server.jar.versions(options.snapshots)).slice(0, 20);
    const installed = server.jar.installed?.version;
    const stored = new Set(server.jar.cached.map((jar) => jar.version));

    return {
      description: `The ${versions.length} newest ${
        options.snapshots ? "versions" : "releases"
      }, install one with "mc-version install <version>":`,
      fields: versions.map((version) => {
        const marks = [
          version.type !== "release" ? version.type : "",
          version.id === installed
            ? "installed"
            : stored.has(version.id)
            ? "downloaded"
            : "",
        ].filter(Boolean);
        return {
          name: `${version.id}${marks.length ? ` (${marks.join(", ")})` : ""}`,
          value: `Released ${version.releaseTime.slice(0, 10)}`,
        };
      }),
    };
  },
});
