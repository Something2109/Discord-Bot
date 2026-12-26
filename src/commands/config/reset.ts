import { defineCommand } from "../../utils/command/Command";
import { config } from "../../utils/Config";

export default defineCommand<{ name: string }>({
  name: "reset",
  description: "Go back to the .env value of a setting",
  options: [{ name: "name", description: "The setting, like mc.timeout", required: true }],
  surfaces: ["cli", "web"],
  run({ options, source }) {
    return config.reset(options.name, source) ?? `${options.name} is back to ${config.get(options.name)}`;
  },
});
