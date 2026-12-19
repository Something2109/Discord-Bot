import { defineCommand } from "../Command";
import { help } from "../Cli";
import { CommandRegistry } from "../Registry";

export default defineCommand<{ command?: string }>({
  name: "help",
  description: "Show the commands and how to use them",
  options: [{ name: "command", description: "The command to show" }],
  surfaces: ["cli"],
  run({ options }) {
    if (options.command) {
      const entry = CommandRegistry.get(options.command, "cli");
      return entry ? help(entry) : `Unknown command "${options.command}"`;
    }

    return [
      "Available commands:",
      ...CommandRegistry.list("cli").map((entry) => help(entry)),
    ].join("\n");
  },
});
