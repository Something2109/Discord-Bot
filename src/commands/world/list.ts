import { defineCommand } from "../../utils/command/Command";
import { guildName, isManager, statusText, worlds } from "./_group";

export default defineCommand({
  name: "list",
  description: "List the Minecraft worlds",
  run(context) {
    const { guildId, client } = context;
    // Managers see every world
    const all = isManager(context);
    const list = worlds.list(all ? undefined : guildId ?? "");

    if (list.length === 0) {
      return all
        ? "There is no world, create one with world new in the console"
        : "This server has no world yet, ask the bot owner to create one";
    }

    return {
      description: `${list.length} world${list.length > 1 ? "s" : ""}:`,
      fields: list.map((world) => {
        const server = world.guild ? guildName(client, world.guild) : "not in a server";
        return {
          name: `${world.name}${world.running ? " (running)" : ""}`,
          value: `${world.folder} · ${statusText(world)} · ${server}`,
        };
      }),
    };
  },
});
