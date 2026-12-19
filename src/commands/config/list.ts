import { defineCommand } from "../../utils/command/Command";
import { config } from "../../utils/Config";

export default defineCommand({
  name: "list",
  description: "Show the settings, their values and where they come from",
  surfaces: ["cli", "web"],
  run() {
    const lines = config
      .list()
      .map((item) => `${item.live ? "" : "*"}${item.name} = ${item.value} (${item.source})`);
    return {
      description: [...lines, "", "* only in .env, read at the start"].join("\n"),
    };
  },
});
