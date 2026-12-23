import { defineGroup, GuildContext } from "../../../utils/command/Command";
import { Database } from "../../../utils/database/Database";

export default defineGroup({
  description: "Answer only some of the times, for the server, a word, a user or both, still counting every time",
});

/** The chances of a reply of the guild of the command. */
export function chanceList(context: GuildContext) {
  return Database.get(context.guildId)?.chances;
}
