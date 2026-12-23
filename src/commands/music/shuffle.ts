import { defineCommand } from "../../utils/command/Command";
import { player, queuePage, sameChannel } from "./_group";

export default defineCommand({
  name: "shuffle",
  description: "Shuffle the songs in the player queue",
  guild: true,
  before: sameChannel,
  run(context) {
    const count = player(context).shuffle();
    const page = queuePage(player(context));
    return count > 0 ? { ...page, description: `Shuffled ${count} songs. ${page.description}` } : page;
  },
});
