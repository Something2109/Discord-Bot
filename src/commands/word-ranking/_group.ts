import { userMention } from "discord.js";
import {
  GuildContext,
  Reply,
  defineGroup,
} from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { Ranking } from "../../utils/database/Lists";

export default defineGroup({
  description: "Track the banned words said in the server",
  title: "Word ranking",
});

/**
 * The banned word list of the guild of the command.
 */
export function wordList(context: GuildContext) {
  return Database.get(context.guildId)?.words;
}

/**
 * The reply messages of the guild of the command.
 */
export function sentenceList(context: GuildContext) {
  return Database.get(context.guildId)?.sentences;
}

export const noGuildData = "This server is not in the database";

/**
 * A reply showing a ranking of users or words.
 */
export function rankingReply(description: string, ranking: Ranking[]): Reply {
  return {
    description: ranking.length > 0 ? description : "Empty list",
    fields: ranking.map(({ id, word, count }, index) => ({
      name: `#${index + 1}. Typed count: ${count}`,
      value: id ? userMention(id) : word ?? "",
    })),
  };
}
