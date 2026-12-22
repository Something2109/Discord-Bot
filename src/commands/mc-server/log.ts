import { defineCommand } from "../../utils/command/Command";
import { server } from "./_group";

export default defineCommand<{ lines?: number }>({
  name: "log",
  description: "Show the last lines of the server log",
  options: [{ name: "lines", description: "How many lines, 30 by default", type: "integer" }],
  // The log has the addresses of the players
  surfaces: ["cli", "web"],
  run({ options }) {
    const count = Math.max(options.lines ?? 30, 1);
    const lines = server.log.since().lines.slice(-count);
    return lines.map((line) => line.text).join("\n") || "The server has not printed anything since the bot started";
  },
});
