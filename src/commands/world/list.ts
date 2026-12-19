import { defineCommand } from "../../utils/command/Command";
import { guildName, isManager, statusText, worlds } from "./_group";

export default defineCommand({
  name: "list",
  description: "List the Minecraft worlds",
  run(context) {
    const { guildId, client } = context;
    // Managers see every world to choose which to allow
    const all = isManager(context);
    const list = worlds.list(all ? undefined : guildId ?? "");

    if (list.length === 0) {
      return all
        ? "There is no world, create one with world new in the console"
        : "This server has no world yet, ask an admin to add one with /world allow";
    }

    return {
      description: `${list.length} world${list.length > 1 ? "s" : ""}:`,
      fields: list.map((world) => {
        const access =
          context.source !== "discord"
            ? world.guilds.length
              ? `allowed in ${world.guilds
                  .map((id) => guildName(client, id))
                  .join(", ")}`
              : "not allowed in any server"
            : world.guilds.includes(guildId ?? "")
            ? "allowed here"
            : "not allowed here";
        return {
          name: `${world.name}${world.running ? " (running)" : ""}`,
          value: `${world.folder} · ${statusText(world)} · ${access}`,
        };
      }),
    };
  },
});
