import { defineCommand } from "../../Command";
import { CliContext } from "../../Cli";

export default defineCommand<{ server: string }>({
  name: "use",
  description: "Run the next console commands for a server",
  options: [
    {
      name: "server",
      description: "The number in the guild list, the id or a part of the name",
      required: true,
    },
  ],
  surfaces: ["cli"],
  run({ options }) {
    const guild = CliContext.find(options.server);
    if (typeof guild === "string") return guild;

    CliContext.select(guild);
    return `Selected ${guild.name} (${guild.id})`;
  },
});
