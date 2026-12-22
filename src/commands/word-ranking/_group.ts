import { userMention } from "discord.js";
import {
  AutocompleteQuery,
  Choice,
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

/** The banned words of the guild containing what is typed. */
export function suggestWords({ typed, guildId }: AutocompleteQuery): Choice[] {
  return (Database.get(guildId)?.words.wordList() ?? [])
    .map(({ word }) => word!)
    .filter((word) => word.includes(typed.toLowerCase()))
    .map((word) => ({ name: word, value: word }));
}

/** The comma separated values of an option, without repeats. */
export const splitList = (text = "") => [
  ...new Set(text.split(",").map((item) => item.trim()).filter(Boolean)),
];

/** Suggest the words for the last item of a comma separated list. */
export function suggestWordList(query: AutocompleteQuery): Choice[] {
  const at = query.typed.lastIndexOf(",") + 1;
  const before = at ? `${query.typed.slice(0, at)} ` : "";
  return suggestWords({ ...query, typed: query.typed.slice(at).trim() })
    .map(({ value }) => ({ name: before + value, value: before + value }))
    .filter(({ value }) => value.length <= 100);
}

/**
 * Read the words and the reply numbers typed for the bound commands.
 * @returns The words and the sentences, or why they are invalid.
 */
export function readBinding(context: GuildContext, words: string, replies?: string) {
  const tracked = wordList(context)?.wordList().map(({ word }) => word) ?? [];
  const list = splitList(words.toLowerCase());
  const unknown = list.filter((word) => !tracked.includes(word));
  if (list.length === 0) return "Give at least one word.";
  if (unknown.length > 0) return `Not in the tracking list: ${unknown.join(", ")}`;

  if (replies === undefined) return { words: list };
  const all = sentenceList(context)?.all() ?? [];
  const numbers = splitList(replies);
  const wrong = numbers.filter((number) => !all[Number(number) - 1]);
  if (numbers.length === 0 || wrong.length > 0) {
    return `Give the numbers of reply list, like 1,3. Not found: ${wrong.join(", ") || replies}`;
  }
  return { words: list, sentences: numbers.map((n) => all[Number(n) - 1].sentence) };
}

/** A message short enough for the whole list to fit one Discord embed. */
export const badMessage = (message: string) =>
  !message || message.length > 150
    ? "The message must have 1 to 150 characters."
    : undefined;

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
