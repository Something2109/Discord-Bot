import { defineCommand } from "../../utils/command/Command";
import { server } from "./_group";

export default defineCommand({
  name: "cached",
  description: "List the versions already downloaded, installed without download",
  // Shows the folders of the bot computer
  surfaces: ["cli"],
  run() {
    const jars = server.jar.cached;
    if (jars.length === 0) return "No version is downloaded yet";

    const current = server.jar.installed?.version;
    const total = jars.reduce((sum, jar) => sum + jar.size, 0);
    return {
      description: `${jars.length} version${jars.length > 1 ? "s" : ""}, ${megabytes(total)} in all:`,
      fields: jars.map((jar) => ({
        name: `${jar.version}${jar.version === current ? " (installed)" : ""}`,
        value: [
          megabytes(jar.size),
          jar.java ? `Java ${jar.java}` : "",
          jar.downloaded ? `downloaded ${jar.downloaded.slice(0, 10)}` : "",
        ]
          .filter(Boolean)
          .join(" · "),
      })),
    };
  },
});

function megabytes(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
