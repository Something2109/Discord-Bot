import { defineCommand } from "../../utils/command/Command";
import { config } from "../../utils/Config";
import { server } from "../../utils/mc-server/instance";
import { ServerStatus } from "../../utils/mc-server/Server";

/** The settings the running server got when it started. */
const AT_START = ["mc.java", "mc.init_memory", "mc.max_memory", "mc.gui"];

export default defineCommand<{ name: string; value: string }>({
  name: "set",
  description: "Change a setting, kept over the .env value",
  options: [
    { name: "name", description: "The setting, like mc.timeout", required: true },
    { name: "value", description: "The new value", required: true },
  ],
  surfaces: ["cli", "web"],
  async run({ options, source }) {
    const refused = config.set(options.name, options.value, source);
    if (refused) return refused;

    const running = (await server.status()) !== ServerStatus.Offline;
    const later = running && AT_START.includes(options.name) ? ", used from the next start of the server" : "";
    return `Set ${options.name} to ${config.get(options.name)}${later}`;
  },
});
