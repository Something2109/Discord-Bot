import { defineCommand } from "../../Command";
import { CliContext } from "../../Cli";

export default defineCommand({
  name: "clear",
  description: "Stop running the console commands for the selected server",
  surfaces: ["cli"],
  run() {
    CliContext.select(undefined);
    return "Cleared the selected server";
  },
});
