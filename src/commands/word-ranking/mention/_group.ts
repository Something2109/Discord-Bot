import { defineGroup, GuildContext, OptionSpec } from "../../../utils/command/Command";
import { Database } from "../../../utils/database/Database";
import { suggestWords } from "../_group";

export default defineGroup({ description: "Choose who is tagged, instead of the author, when a word is said" });

/** The tagged users of the guild of the command. */
export function mentionList(context: GuildContext) {
  return Database.get(context.guildId)?.mentions;
}

export const mentionOptions: OptionSpec[] = [
  { name: "word", description: "The tracked word", required: true, autocomplete: suggestWords },
  { name: "user", description: "The user to tag", type: "user", required: true },
];
