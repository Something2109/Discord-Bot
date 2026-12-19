import { defineCommand } from "../../utils/command/Command";
import { guildName, worlds } from "./_group";

export default defineCommand<{ world: string }>({
  name: "allow",
  description: "Let this server start a Minecraft world",
  options: [
    {
      name: "world",
      description: "The name or folder of the world",
      required: true,
      // On Discord, only the worlds no other server uses can be taken
      autocomplete: ({ typed, guildId, source }) =>
        worlds
          .list()
          .filter(
            (world) =>
              world.status !== "missing" &&
              !world.guilds.includes(guildId ?? "") &&
              (source !== "discord" || world.guilds.length === 0)
          )
          .filter((world) =>
            `${world.name} ${world.folder}`
              .toLowerCase()
              .includes(typed.toLowerCase())
          )
          .map((world) => ({ name: world.name, value: world.folder })),
    },
  ],
  permission: "ManageGuild",
  guild: true,
  run(context) {
    const world = worlds.find(context.options.world);
    if (typeof world === "string") return world;

    const others = world.guilds.filter((id) => id !== context.guildId);
    // Sharing a world of another server is decided by whoever runs the bot
    if (context.source === "discord" && others.length > 0) {
      return `${world.name} is used by ${others
        .map((id) => guildName(context.client, id))
        .join(", ")}, it can only be shared from the bot console`;
    }

    const name = guildName(context.client, context.guildId);
    return worlds.allow(context.guildId, world.folder)
      ? `${name} can now start ${world.name}`
      : `${name} could already start ${world.name}`;
  },
});
