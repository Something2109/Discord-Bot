import { userMention } from "discord.js";
import {
  AutocompleteQuery,
  Choice,
  GuildContext,
  OptionSpec,
  Reply,
  defineGroup,
} from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import { images } from "../../utils/images/ImageStore";
import { Ranking } from "../../utils/database/Lists";
import type { CooldownTarget } from "../../utils/database/WordRules";
import type { TrackedWord } from "../../utils/web/types";
import { wordKey } from "../../utils/words/findWords";
import { splitList, suggestReplyNumber, suggestReplyNumbers } from "../../utils/replies/search";

export { showReply, splitList } from "../../utils/replies/search";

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

/** Which messages of the guild of the command are counted. */
export function wordRules(context: GuildContext) {
  return Database.get(context.guildId)?.wordRules;
}

/**
 * The reply messages of the guild of the command.
 */
export function sentenceList(context: GuildContext) {
  return Database.get(context.guildId)?.sentences;
}

export const noGuildData = "This server is not in the database";
export const blankWord = "The word cannot be blank.";

/** How a word is matched, the same when adding and changing it. */
export const matchOptions: OptionSpec[] = [
  {
    name: "anywhere",
    description: "Also match inside other words, like bad in badge",
    type: "boolean",
  },
  {
    name: "disguised",
    description: "Also match stretched or split, like baaad or b.a.d; with anywhere, only for long words",
    type: "boolean",
  },
  {
    name: "lookalike",
    description: "Also match without accents or with digits for letters, like ngoc for ngốc or b4d for bad",
    type: "boolean",
  },
];

/** A word with the options turned on for it. */
export function showWord({ word, anywhere, disguised, lookalike }: TrackedWord) {
  const options = [anywhere && "anywhere", disguised && "disguised", lookalike && "lookalike"].filter(Boolean);
  return options.length > 0 ? `${word} (${options.join(", ")})` : word;
}

/** The banned words of the guild containing what is typed. */
export function suggestWords({ typed, guildId }: AutocompleteQuery): Choice[] {
  return (Database.get(guildId)?.words.wordList() ?? [])
    .filter(({ word }) => wordKey(word).includes(wordKey(typed)))
    .map((item) => ({ name: showWord(item), value: item.word }));
}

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
  const tracked = wordList(context);
  const typed = splitList(words.toLowerCase());
  const unknown = typed.filter((word) => tracked?.find(word) === undefined);
  if (typed.length === 0) return "Give at least one word.";
  if (unknown.length > 0) return `Not in the tracking list: ${unknown.join(", ")}`;
  const list = [...new Set(typed.map((word) => tracked!.find(word)!))];

  if (replies === undefined) return { words: list };
  const all = sentenceList(context)?.all() ?? [];
  const numbers = splitList(replies);
  const wrong = numbers.filter((number) => !all[Number(number) - 1]);
  if (numbers.length === 0 || wrong.length > 0) {
    return `Give the numbers of reply list, like 1,3. Not found: ${wrong.join(", ") || replies}`;
  }
  return { words: list, ids: numbers.map((n) => all[Number(n) - 1].id) };
}

const replies = ({ guildId }: AutocompleteQuery) => Database.get(guildId)?.sentences.all() ?? [];

export const suggestReply = (query: AutocompleteQuery) => suggestReplyNumber(replies(query), query.typed);

export const suggestReplyList = (query: AutocompleteQuery) => suggestReplyNumbers(replies(query), query.typed);

export function suggestImages({ typed }: AutocompleteQuery): Choice[] {
  return images
    .list()
    .filter((name) => name.toLowerCase().includes(typed.toLowerCase()))
    .map((name) => ({ name, value: name }));
}

/** Why a reply cannot be saved, if so. */
export function badReply(sentence: string, image: string) {
  // Short enough for the whole list to fit one Discord embed
  if (sentence.length > 150) return "The message must have at most 150 characters.";
  if (!sentence && !image) return "Give a message, an image or both.";
  if (image && !images.path(image)) return `There is no image named ${image}`;
}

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

/** The word and the user a cooldown or a chance may be for. */
export const targetOptions: OptionSpec[] = [
  { name: "word", description: "Only for this word", autocomplete: suggestWords },
  { name: "user", description: "Only for this user", type: "user" },
];

/**
 * Read the word and the user typed, the word as it is saved.
 * @returns Who the cooldown is for, or why it cannot be.
 */
export function readTarget(context: GuildContext<{ word?: string; user?: string }>): CooldownTarget | string {
  const { word, user } = context.options;
  const saved = word?.trim() ? wordList(context)?.find(word) : undefined;
  if (word?.trim() && saved === undefined) return `The word ${word} is not tracked.`;
  if (user && !/^\d+$/.test(user)) return "Give a user, like @Name or the id.";
  return { word: saved, userId: user || undefined };
}

/** Who a cooldown or a chance is for, in words. */
export function showTarget({ word, userId }: CooldownTarget) {
  const user = userId ? userMention(userId) : "";
  if (word && user) return `${word} for ${user}`;
  return word ?? (user ? `every word of ${user}` : "the server");
}

/** The languages of help and check. */
export const LANGUAGES = { vi: "Tiếng Việt", en: "English" } as const;

export type Language = keyof typeof LANGUAGES;

export const languageOption: OptionSpec = {
  name: "language",
  description: "vi or en, vi if empty",
  autocomplete: ({ typed }) =>
    Object.entries(LANGUAGES)
      .filter(([value, name]) => `${value} ${name}`.toLowerCase().includes(typed.toLowerCase()))
      .map(([value, name]) => ({ name, value })),
};

/** @returns The language typed, Vietnamese if empty, or why it is not one. */
export function readLanguage(typed?: string): Language | string {
  const value = typed?.trim().toLowerCase() || "vi";
  return value in LANGUAGES ? (value as Language) : "The language must be vi or en.";
}
