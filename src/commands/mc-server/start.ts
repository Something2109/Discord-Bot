import { defineCommand } from "../../utils/command/Command";
import { ServerStatus } from "../../utils/mc-server/Server";
import { World } from "../../utils/mc-server/world/WorldService";
import { guildScope } from "../../utils/mc-server/world/guildScope";
import { checkGuild, sendUpdatesHere } from "../../utils/mc-server/checkGuild";
import { server, serverPanel, worlds } from "./_group";

type Options = { world?: string };

export default defineCommand<Options>({
  name: "start",
  description: "Start the minecraft server",
  options: [
    {
      name: "world",
      description: "The world to load",
      autocomplete: (query) => worlds.suggest(query.typed, guildScope(query)),
    },
  ],
  before: checkGuild,
  async run(context) {
    sendUpdatesHere(context);
    // Every answer is the panel, so a button press keeps its buttons
    const reply = (description: string) => serverPanel.reply(description, context);

    let status = await server.status();
    if (status === ServerStatus.Offline) {
      // On Discord only the worlds of the guild, on the console any world
      const scope = guildScope(context);
      const world: World | string = context.options.world
        ? worlds.find(context.options.world, scope)
        : worlds.choose(server.world, scope);
      if (typeof world === "string") return reply(world);
      // Refused here too, so the reason is the answer and not only an update
      if (!world.guild) return reply(`${world.name} is not in a server, move it to one first with world move`);

      server.world = world.id;
      status = await server.start();
    }

    switch (status) {
      case ServerStatus.Online:
        return reply("Server has already started");
      case ServerStatus.Offline:
        return reply("Failed to start server");
      case ServerStatus.Starting:
        return reply("Server is starting");
      case ServerStatus.Stopping:
        return reply("Server is stopping, start it again once it has stopped");
    }
  },
});
