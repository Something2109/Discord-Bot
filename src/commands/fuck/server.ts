import { defineCommand } from "../../utils/command/Command";

export default defineCommand({
  name: "server",
  description: "Fuck the server",
  surfaces: ["discord"],
  guild: true,
  run: ({ interaction }) => `Fuck ${interaction!.guild!.name}`,
});
