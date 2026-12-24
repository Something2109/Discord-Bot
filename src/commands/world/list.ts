import { defineCommand } from "../../utils/command/Command";
import { guildScope, serverText, statusText, versionText, worlds } from "./_group";

export default defineCommand({
  name: "list",
  description: "List the Minecraft worlds",
  run(context) {
    const scope = guildScope(context);
    const list = worlds.list(scope);

    if (list.length === 0) {
      return scope === undefined
        ? "There is no world, create one with world new in the console"
        : "This server has no world yet, ask the bot owner to create one";
    }

    return {
      description: `${list.length} world${list.length > 1 ? "s" : ""}:`,
      fields: list.map((world) => {
        const error = worlds.fileError(world.id);
        const details = [world.folder, statusText(world), `version ${versionText(world)}`];
        // On Discord every world is of this guild
        if (scope === undefined) details.push(serverText(context.client, world));
        return {
          name: `${world.name}${world.running ? " (running)" : ""}`,
          value: details.join(" · ") + (error ? `\nBroken file: ${error}` : ""),
        };
      }),
    };
  },
});
