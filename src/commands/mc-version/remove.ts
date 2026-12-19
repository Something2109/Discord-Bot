import { defineCommand } from "../../utils/command/Command";
import { server } from "./_group";

export default defineCommand<{ version: string }>({
  name: "remove",
  description: "Delete a downloaded version to free space",
  options: [
    {
      name: "version",
      description: "The downloaded version",
      required: true,
      autocomplete: ({ typed }) => {
        const current = server.jar.installed?.version;
        return server.jar.cached
          .filter((jar) => jar.version !== current && jar.version.includes(typed.trim()))
          .map((jar) => ({ name: jar.version, value: jar.version }));
      },
    },
  ],
  // Deletes files on the bot computer
  surfaces: ["cli"],
  run({ options }) {
    try {
      server.jar.remove(options.version.trim());
      return `Deleted Minecraft ${options.version}, it is downloaded again if installed`;
    } catch (error) {
      return `Cannot delete ${options.version}: ${(error as Error).message}`;
    }
  },
});
