import { defineCommand } from "../../utils/command/Command";
import { findGuild, guildName, suggestGuilds, worlds } from "./_group";

export default defineCommand<{ world: string; guild: string }>({
  name: "move",
  description: "Move a world and its backups to another server",
  options: [
    {
      name: "world",
      description: "The name or folder of the world",
      required: true,
      autocomplete: ({ typed }) => worlds.suggest(typed),
    },
    {
      name: "guild",
      description: "The server to move it to, by name or id",
      required: true,
      autocomplete: suggestGuilds,
    },
  ],
  // Gives a world to another guild, which no guild decides alone
  surfaces: ["cli", "web"],
  run({ options, client }) {
    const world = worlds.find(options.world);
    if (typeof world === "string") return world;
    const guild = findGuild(client, options.guild);
    if (typeof guild === "string") return guild;

    let moved: ReturnType<typeof worlds.move>;
    try {
      moved = worlds.move(world.id, guild.id);
    } catch (error) {
      return `Cannot move ${world.name}: ${(error as Error).message}`;
    }
    if (typeof moved === "string") return moved;

    return `Moved ${world.name} and its backups to ${guildName(client, guild.id)}, in the folder ${moved.id}`;
  },
});
