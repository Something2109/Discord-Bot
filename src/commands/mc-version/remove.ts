import { defineCommand } from "../../utils/command/Command";
import { runningVersion, server } from "./_group";

export default defineCommand<{ version: string }>({
  name: "remove",
  description: "Delete a downloaded version to free space",
  options: [
    {
      name: "version",
      description: "The downloaded version",
      required: true,
      autocomplete: ({ typed }) => {
        const running = runningVersion();
        return server.jar.cached
          .filter((jar) => jar.version !== running && jar.version.includes(typed.trim()))
          .map((jar) => ({ name: jar.version, value: jar.version }));
      },
    },
  ],
  // Deletes files on the bot computer
  surfaces: ["cli"],
  run({ options }) {
    const version = options.version.trim();
    try {
      server.jar.remove(version, runningVersion());
      return `Deleted Minecraft ${version}, a world on it downloads it again at its next start`;
    } catch (error) {
      return `Cannot delete ${version}: ${(error as Error).message}`;
    }
  },
});
