import { Context, defineCommand } from "../../utils/command/Command";
import { ServerStatus } from "../../utils/mc-server/Server";
import { World } from "../../utils/mc-server/world/WorldService";
import { checkGuild, playersReply, server, worlds } from "./_group";

type Options = { world?: string };

/**
 * The world to start: on Discord one the guild is allowed to start,
 * on the console any world.
 * @returns The world, or the reason there is none.
 */
function chooseWorld({ source, guildId, options }: Context<Options>) {
  const scope = source === "discord" ? guildId ?? "" : undefined;

  if (options.world) return worlds.find(options.world, scope);

  // Keep the last world if allowed, else the first one available
  const last = worlds.get(server.world);
  if (last && last.status !== "missing" && (!scope || worlds.canUse(scope, last.folder)))
    return last;

  return (
    worlds.list(scope).find((world) => world.status !== "missing") ??
    "No world is available for this server, an admin can add one with /world allow"
  );
}

export default defineCommand<Options>({
  name: "start",
  description: "Start the minecraft server",
  options: [
    {
      name: "world",
      description: "The world to load",
      autocomplete: ({ typed, guildId, source }) =>
        worlds.suggest(typed, source === "discord" ? guildId ?? "" : undefined),
    },
  ],
  before: checkGuild,
  async run(context) {
    let status = await server.status();
    if (status === ServerStatus.Offline) {
      const world: World | string = chooseWorld(context);
      if (typeof world === "string") return world;
      if (world.status === "missing")
        return `The folder of the world ${world.name} is missing`;

      server.world = world.folder;
      status = await server.start();
    }

    switch (status) {
      case ServerStatus.Online:
        return playersReply("Server has already started");
      case ServerStatus.Offline:
        return playersReply("Failed to start server");
      case ServerStatus.Starting:
        return playersReply("Server is starting");
      case ServerStatus.Stopping:
        return "Server is stopping, start it again once it has stopped";
    }
  },
});
