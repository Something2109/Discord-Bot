import { Context, defineCommand } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { ServerStatus } from "../../utils/mc-server/Server";
import { checkGuild, playersReply, server } from "./_group";

type Options = { world?: string };

/**
 * The world folder to start: on Discord one of the worlds of the guild,
 * on the console any world folder of the server.
 */
function chooseWorld({ source, guildId, options }: Context<Options>) {
  if (source === "cli") {
    if (!options.world) return server.world;
    return server.isAvailable(options.world) ? options.world : undefined;
  }

  const worlds = Database.get(guildId)?.worlds;
  if (!worlds) return undefined;
  return (
    worlds.get(options.world)?.value ??
    worlds.get(server.world)?.value ??
    worlds.worldList[0]?.value
  );
}

export default defineCommand<Options>({
  name: "start",
  description: "Start the minecraft server",
  options: [
    {
      name: "world",
      description: "The world to load",
      // The console takes any world folder, checked when starting
      choices: (guildId, surface) =>
        surface === "discord"
          ? Database.get(guildId)?.worlds.worldList ?? []
          : [],
    },
  ],
  before: checkGuild,
  async run(context) {
    let status = await server.status();
    if (status === ServerStatus.Offline) {
      const world = chooseWorld(context);
      if (!world) return "No valid world is available run";

      server.world = world;
      status = await server.start();
    }

    switch (status) {
      case ServerStatus.Online:
        return playersReply("Server has already started");
      case ServerStatus.Offline:
        return playersReply("Failed to start server");
      case ServerStatus.Starting:
        return playersReply("Server is starting");
    }
  },
});
